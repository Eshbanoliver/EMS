import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import {
  calculateCheckoutMetrics,
  getDateKeyInTz,
  DEFAULT_TIMEZONE,
} from "@/lib/calculations/attendance";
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
    (await prisma.attendanceRule.findFirst({ where: { isDefault: true } })) ?? {
      timezone: DEFAULT_TIMEZONE,
      officeStartTime: "09:00",
      officeEndTime: "18:00",
      lateArrivalLimit: "09:30",
      halfDayLimit: "12:00",
      minimumWorkingHours: 8,
      overtimeStartTime: "18:00",
      weeklyOffDays: ["SUNDAY"],
    };

  const now = new Date();
  const dateKey = getDateKeyInTz(now, rule.timezone || DEFAULT_TIMEZONE);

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

  const { workingHours, overtimeHours } = calculateCheckoutMetrics(
    existing.checkInTime,
    now,
    breakMinutes,
    rule
  );

  const attendance = await prisma.attendance.update({
    where: { id: existing.id },
    data: {
      checkOutTime: now,
      breakMinutes,
      workingHours,
      overtimeHours,
    },
  });

  await logActivity({
    userId: session.userId,
    action: "ATTENDANCE_CHECK_OUT",
    entityType: "Attendance",
    entityId: attendance.id,
    details: { dateKey, workingHours, overtimeHours },
  });

  return NextResponse.json({ attendance });
}
