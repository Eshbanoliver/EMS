import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import {
  calculateCheckoutMetrics,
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

  if (!session.employeeId) {
    return NextResponse.json(
      { error: "No employee profile linked to this account" },
      { status: 400 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const breakMinutes = Math.max(0, Math.min(480, Number(body?.breakMinutes || 0)));

  const rule =
    (await prisma.attendanceRule.findFirst({ where: { isDefault: true } })) ??
    DEFAULT_ATTENDANCE_RULE;

  const tz = rule.timezone || DEFAULT_TIMEZONE;
  const now = new Date();
  const dateKey = getDateKeyInTz(now, tz);

  const emp = await prisma.employee.findUnique({
    where: { id: session.employeeId },
    select: { status: true, joiningDate: true },
  });
  if (!emp || emp.status !== "ACTIVE") {
    return NextResponse.json(
      { error: "Attendance is only active for approved employees." },
      { status: 403 }
    );
  }
  const joiningDateKey = getDateKeyInTz(emp.joiningDate, tz);
  if (dateKey < joiningDateKey) {
    return NextResponse.json(
      { error: `Attendance starts from your joining date (${joiningDateKey}).` },
      { status: 400 }
    );
  }

  const existing = await prisma.attendance.findUnique({
    where: {
      employeeId_dateKey: { employeeId: session.employeeId, dateKey },
    },
  });

  if (!existing || !existing.checkInTime) {
    return NextResponse.json(
      { error: "Cannot check out before checking in today" },
      { status: 400 }
    );
  }

  if (existing.checkOutTime) {
    return NextResponse.json(
      { error: "Already checked out for today", attendance: existing },
      { status: 409 }
    );
  }

  const { workingHours, overtimeHours, finalStatus, requiresHalfDayApproval } =
    calculateCheckoutMetrics(
      existing.checkInTime,
      now,
      breakMinutes,
      rule,
      existing.status
    );

  const attendance = await prisma.attendance.update({
    where: { id: existing.id },
    data: {
      checkOutTime: now,
      breakMinutes,
      workingHours,
      overtimeHours,
      status: finalStatus,
      halfDayApproved: requiresHalfDayApproval ? false : existing.halfDayApproved,
      isFinalized: true,
    },
  });

  await logActivity({
    userId: session.userId,
    action: "ATTENDANCE_CHECK_OUT",
    entityType: "Attendance",
    entityId: attendance.id,
    details: {
      dateKey,
      workingHours,
      overtimeHours,
      finalStatus,
      requiresHalfDayApproval,
    },
  });

  triggerNonBlockingSheetsSync("check-out", () =>
    syncAttendanceRecordToSheets(attendance.id)
  );

  return NextResponse.json({ attendance });
}
