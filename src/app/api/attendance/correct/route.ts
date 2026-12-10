import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { attendanceCorrectionSchema } from "@/lib/validations";
import {
  calculateCheckoutMetrics,
  determineCheckInResult,
  getDateKeyInTz,
  DEFAULT_TIMEZONE,
  DEFAULT_ATTENDANCE_RULE,
} from "@/lib/calculations/attendance";
import {
  syncAttendanceRecordToSheets,
  triggerNonBlockingSheetsSync,
} from "@/lib/google-sheets/sync";
import { logActivity } from "@/lib/utils/audit";

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth({ roles: ["SUPER_ADMIN", "ADMIN", "MANAGER"] });
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const body = await request.json();
  const parsed = attendanceCorrectionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid correction payload" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const targetEmployee = await prisma.employee.findUnique({
    where: { id: data.employeeId },
    select: {
      id: true,
      fullName: true,
      status: true,
      joiningDate: true,
      reportingManagerId: true,
    },
  });
  if (!targetEmployee) {
    return NextResponse.json({ error: "Employee not found" }, { status: 404 });
  }

  if (targetEmployee.status === "PENDING_APPROVAL") {
    return NextResponse.json(
      { error: "Approve the employee before logging attendance records" },
      { status: 400 }
    );
  }

  if (!isAdminRole(session.roleCode)) {
    if (
      session.roleCode === "MANAGER" &&
      targetEmployee.reportingManagerId !== session.employeeId
    ) {
      return NextResponse.json(
        { error: "Managers can only correct attendance for their direct team" },
        { status: 403 }
      );
    }
  }

  const rule =
    (await prisma.attendanceRule.findFirst({ where: { isDefault: true } })) ??
    DEFAULT_ATTENDANCE_RULE;

  const joiningDateKey = getDateKeyInTz(
    targetEmployee.joiningDate,
    rule.timezone || DEFAULT_TIMEZONE
  );
  if (data.dateKey < joiningDateKey) {
    return NextResponse.json(
      {
        error: `Cannot record attendance prior to employee joining date (${joiningDateKey})`,
      },
      { status: 400 }
    );
  }

  const checkInDate = data.checkInTime ? new Date(data.checkInTime) : null;
  const checkOutDate = data.checkOutTime ? new Date(data.checkOutTime) : null;

  if (checkInDate && checkOutDate && checkOutDate < checkInDate) {
    return NextResponse.json(
      { error: "Check-out time cannot be earlier than check-in time" },
      { status: 400 }
    );
  }

  let lateMinutes = 0;
  if (checkInDate && data.status !== "ABSENT" && data.status !== "LEAVE" && data.status !== "HOLIDAY") {
    lateMinutes = determineCheckInResult(checkInDate, rule, false).lateMinutes;
  }

  let workingHours = 0;
  let overtimeHours = 0;
  if (checkInDate && checkOutDate) {
    const metrics = calculateCheckoutMetrics(
      checkInDate,
      checkOutDate,
      data.breakMinutes,
      rule,
      data.status
    );
    workingHours = metrics.workingHours;
    overtimeHours = metrics.overtimeHours;
  }

  const existing = await prisma.attendance.findUnique({
    where: {
      employeeId_dateKey: {
        employeeId: data.employeeId,
        dateKey: data.dateKey,
      },
    },
  });

  const dateObj = new Date(`${data.dateKey}T00:00:00.000Z`);

  const attendance = await prisma.attendance.upsert({
    where: {
      employeeId_dateKey: {
        employeeId: data.employeeId,
        dateKey: data.dateKey,
      },
    },
    update: {
      status: data.status,
      checkInTime: checkInDate,
      checkOutTime: checkOutDate,
      breakMinutes: data.breakMinutes,
      workingHours,
      overtimeHours,
      lateMinutes,
      halfDayApproved:
        data.status === "HALF_DAY" ? Boolean(data.halfDayApproved ?? true) : false,
      isFinalized: data.isFinalized,
      correctedByUserId: session.userId,
      correctionReason: data.correctionReason,
      notes: data.notes ?? existing?.notes ?? null,
    },
    create: {
      employeeId: data.employeeId,
      dateKey: data.dateKey,
      date: dateObj,
      status: data.status,
      checkInTime: checkInDate,
      checkOutTime: checkOutDate,
      breakMinutes: data.breakMinutes,
      workingHours,
      overtimeHours,
      lateMinutes,
      halfDayApproved:
        data.status === "HALF_DAY" ? Boolean(data.halfDayApproved ?? true) : false,
      isFinalized: data.isFinalized,
      correctedByUserId: session.userId,
      correctionReason: data.correctionReason,
      notes: data.notes || null,
    },
  });

  await logActivity({
    userId: session.userId,
    action: "ATTENDANCE_CORRECTION",
    entityType: "Attendance",
    entityId: attendance.id,
    details: {
      employeeName: targetEmployee.fullName,
      dateKey: data.dateKey,
      previousStatus: existing?.status || null,
      newStatus: attendance.status,
      halfDayApproved: attendance.halfDayApproved,
      correctionReason: data.correctionReason,
    },
  });

  triggerNonBlockingSheetsSync("attendance-correction", () =>
    syncAttendanceRecordToSheets(attendance.id)
  );

  return NextResponse.json({ attendance });
}
