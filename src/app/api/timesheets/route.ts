import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { timesheetEntrySchema } from "@/lib/validations";
import {
  calculateRemainingTime,
  calculateTaskDuration,
  getTaskTimingStatus,
} from "@/lib/calculations/timesheet";
import { addDays, format, parseISO } from "date-fns";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const sp = request.nextUrl.searchParams;
  const employeeIdParam = sp.get("employeeId") || "";

  let empWhere: Record<string, unknown> = {};
  if (isAdminRole(session.roleCode)) {
    if (employeeIdParam) empWhere = { employeeId: employeeIdParam };
  } else if (session.roleCode === "MANAGER" && session.employeeId) {
    empWhere = employeeIdParam
      ? { employeeId: employeeIdParam }
      : {
          OR: [
            { employeeId: session.employeeId },
            { employee: { reportingManagerId: session.employeeId } },
          ],
        };
  } else if (session.employeeId) {
    empWhere = { employeeId: session.employeeId };
  } else {
    return NextResponse.json({
      workingTimesheets: [],
      taskTimesheets: [],
      attendanceEntries: [],
    });
  }

  const [workingTimesheets, tasks, attendanceEntries] = await Promise.all([
    prisma.timesheet.findMany({
      where: empWhere,
      include: {
        employee: { select: { id: true, employeeCode: true, fullName: true } },
        entries: { orderBy: { dateKey: "asc" } },
      },
      orderBy: { weekStartDate: "desc" },
      take: 24,
    }),
    prisma.task.findMany({
      where: isAdminRole(session.roleCode)
        ? employeeIdParam
          ? { assignedToId: employeeIdParam }
          : {}
        : session.roleCode === "MANAGER" && session.employeeId
          ? {
              OR: [
                { assignedById: session.employeeId },
                { assignedToId: session.employeeId },
                { assignedTo: { reportingManagerId: session.employeeId } },
              ],
            }
          : { assignedToId: session.employeeId! },
      include: {
        assignedTo: { select: { id: true, fullName: true, employeeCode: true } },
      },
      orderBy: { deliveryDeadline: "asc" },
    }),
    prisma.attendance.findMany({
      where: empWhere,
      orderBy: { dateKey: "desc" },
      take: 31,
    }),
  ]);

  const now = new Date();
  const taskTimesheets = tasks.map((t) => {
    const timingStatus = getTaskTimingStatus(t.deliveryDeadline, t.status, now);
    const remaining = calculateRemainingTime(t.deliveryDeadline, t.status, now);
    const duration = calculateTaskDuration(t.acceptedAt, t.deliveryDeadline);
    return {
      id: t.id,
      taskCode: t.taskCode,
      title: t.title,
      assignee: t.assignedTo,
      acceptedAt: t.acceptedAt,
      deliveryDeadline: t.deliveryDeadline,
      status: t.status,
      progress: t.progress,
      duration,
      remaining,
      timingStatus,
    };
  });

  return NextResponse.json({
    workingTimesheets,
    taskTimesheets,
    attendanceEntries,
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  if (!auth.session.employeeId) {
    return NextResponse.json({ error: "Employee profile required" }, { status: 400 });
  }

  const body = await request.json();
  const parsed = timesheetEntrySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid timesheet data" },
      { status: 400 }
    );
  }

  const { weekStartDate, entries, submit } = parsed.data;
  const weekEndDate = format(addDays(parseISO(weekStartDate), 6), "yyyy-MM-dd");

  const totalHours = Math.round(
    entries.reduce((acc, e) => acc + e.workingHours, 0) * 100
  ) / 100;
  const overtimeHours = Math.round(
    entries.reduce((acc, e) => acc + e.overtimeHours, 0) * 100
  ) / 100;

  const employeeId = auth.session.employeeId;

  const timesheet = await prisma.$transaction(async (tx) => {
    const existing = await tx.timesheet.findUnique({
      where: { employeeId_weekStartDate: { employeeId, weekStartDate } },
    });

    if (existing && existing.status === "APPROVED") {
      throw new Error("Approved timesheets cannot be modified");
    }

    const ts = await tx.timesheet.upsert({
      where: { employeeId_weekStartDate: { employeeId, weekStartDate } },
      update: {
        totalHours,
        overtimeHours,
        status: submit ? "SUBMITTED" : "DRAFT",
      },
      create: {
        employeeId,
        weekStartDate,
        weekEndDate,
        totalHours,
        overtimeHours,
        status: submit ? "SUBMITTED" : "DRAFT",
      },
    });

    for (const entry of entries) {
      const att = await tx.attendance.findUnique({
        where: { employeeId_dateKey: { employeeId, dateKey: entry.dateKey } },
        select: { id: true, checkInTime: true, checkOutTime: true },
      });

      await tx.timesheetEntry.upsert({
        where: {
          timesheetId_dateKey: { timesheetId: ts.id, dateKey: entry.dateKey },
        },
        update: {
          breakMinutes: entry.breakMinutes,
          workingHours: entry.workingHours,
          overtimeHours: entry.overtimeHours,
          taskSummary: entry.taskSummary || null,
          attendanceId: att?.id ?? null,
          checkInTime: att?.checkInTime ?? null,
          checkOutTime: att?.checkOutTime ?? null,
        },
        create: {
          timesheetId: ts.id,
          employeeId,
          dateKey: entry.dateKey,
          breakMinutes: entry.breakMinutes,
          workingHours: entry.workingHours,
          overtimeHours: entry.overtimeHours,
          taskSummary: entry.taskSummary || null,
          attendanceId: att?.id ?? null,
          checkInTime: att?.checkInTime ?? null,
          checkOutTime: att?.checkOutTime ?? null,
        },
      });
    }

    return tx.timesheet.findUnique({
      where: { id: ts.id },
      include: { entries: { orderBy: { dateKey: "asc" } } },
    });
  });

  return NextResponse.json({ timesheet }, { status: 201 });
}
