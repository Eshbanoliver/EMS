import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import {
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
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const body = await request.json().catch(() => ({}));
  const requestedEmpId = body?.employeeId as string | undefined;

  let targetEmployeeId = session.employeeId;
  if (requestedEmpId && requestedEmpId !== session.employeeId) {
    if (!isAdminRole(session.roleCode) && session.roleCode !== "MANAGER") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (session.roleCode === "MANAGER") {
      const emp = await prisma.employee.findUnique({
        where: { id: requestedEmpId },
        select: { reportingManagerId: true },
      });
      if (!emp || emp.reportingManagerId !== session.employeeId) {
        return NextResponse.json(
          { error: "Managers can only mark attendance for their team" },
          { status: 403 }
        );
      }
    }
    targetEmployeeId = requestedEmpId;
  }

  if (!targetEmployeeId) {
    return NextResponse.json(
      { error: "No employee profile linked to this account" },
      { status: 400 }
    );
  }

  const rule =
    (await prisma.attendanceRule.findFirst({ where: { isDefault: true } })) ??
    DEFAULT_ATTENDANCE_RULE;

  const tz = rule.timezone || DEFAULT_TIMEZONE;
  const now = new Date();
  const dateKey = getDateKeyInTz(now, tz);

  const targetEmployee = await prisma.employee.findUnique({
    where: { id: targetEmployeeId },
    select: { id: true, status: true, joiningDate: true, fullName: true },
  });

  if (!targetEmployee) {
    return NextResponse.json({ error: "Employee record not found" }, { status: 404 });
  }

  if (targetEmployee.status !== "ACTIVE") {
    return NextResponse.json(
      {
        error:
          targetEmployee.status === "PENDING_APPROVAL"
            ? "Attendance is locked until your registration is approved by Super Admin."
            : `Attendance cannot be logged while employment status is ${targetEmployee.status}.`,
      },
      { status: 403 }
    );
  }

  const joiningDateKey = getDateKeyInTz(targetEmployee.joiningDate, tz);
  if (dateKey < joiningDateKey) {
    return NextResponse.json(
      {
        error: `Attendance starts from your joining date (${joiningDateKey}).`,
      },
      { status: 400 }
    );
  }

  const existing = await prisma.attendance.findUnique({
    where: { employeeId_dateKey: { employeeId: targetEmployeeId, dateKey } },
  });
  if (existing?.checkInTime) {
    return NextResponse.json(
      { error: "Already checked in today", attendance: existing },
      { status: 409 }
    );
  }

  const holiday = await prisma.holiday.findUnique({ where: { dateKey } });
  const { status, lateMinutes } = determineCheckInResult(
    now,
    rule,
    Boolean(holiday)
  );

  const attendance = await prisma.attendance.upsert({
    where: { employeeId_dateKey: { employeeId: targetEmployeeId, dateKey } },
    update: {
      checkInTime: now,
      status,
      lateMinutes,
      isFinalized: false,
      notes: body?.notes || null,
    },
    create: {
      employeeId: targetEmployeeId,
      dateKey,
      date: now,
      checkInTime: now,
      status,
      lateMinutes,
      isFinalized: false,
      notes: body?.notes || null,
    },
  });

  await logActivity({
    userId: session.userId,
    action: "ATTENDANCE_CHECK_IN",
    entityType: "Attendance",
    entityId: attendance.id,
    details: { dateKey, status, lateMinutes },
  });

  triggerNonBlockingSheetsSync("check-in", () =>
    syncAttendanceRecordToSheets(attendance.id)
  );

  return NextResponse.json({ attendance }, { status: 201 });
}
