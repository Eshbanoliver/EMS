import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { scheduleSchema } from "@/lib/validations";
import { timeToMinutes } from "@/lib/calculations/attendance";
import { createNotification, logActivity } from "@/lib/utils/audit";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const sp = request.nextUrl.searchParams;
  const employeeId = sp.get("employeeId") || "";
  const month = sp.get("month") || ""; // YYYY-MM

  const where: Record<string, unknown> = {};
  if (isAdminRole(session.roleCode)) {
    if (employeeId) where.employeeId = employeeId;
  } else if (session.roleCode === "MANAGER" && session.employeeId) {
    where.OR = [
      { employeeId: session.employeeId },
      { employee: { reportingManagerId: session.employeeId } },
    ];
    if (employeeId) where.employeeId = employeeId;
  } else if (session.employeeId) {
    where.employeeId = session.employeeId;
  } else {
    return NextResponse.json({ schedules: [] });
  }

  if (month) {
    where.workDate = { startsWith: month };
  }

  const schedules = await prisma.workSchedule.findMany({
    where,
    include: {
      employee: {
        select: {
          id: true,
          employeeCode: true,
          fullName: true,
          department: { select: { name: true } },
        },
      },
    },
    orderBy: [{ workDate: "asc" }, { startTime: "asc" }],
  });

  return NextResponse.json({ schedules });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth({ permission: "schedules:manage" });
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const body = await request.json();
  const parsed = scheduleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid schedule payload" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const startMin = timeToMinutes(data.startTime);
  const endMin = timeToMinutes(data.endTime);
  if (endMin <= startMin) {
    return NextResponse.json(
      { error: "End time must be after start time" },
      { status: 400 }
    );
  }

  const emp = await prisma.employee.findUnique({
    where: { id: data.employeeId },
    select: { id: true, userId: true, reportingManagerId: true },
  });
  if (!emp) {
    return NextResponse.json({ error: "Employee not found" }, { status: 404 });
  }

  if (
    !isAdminRole(session.roleCode) &&
    session.employeeId &&
    emp.reportingManagerId !== session.employeeId &&
    emp.id !== session.employeeId
  ) {
    return NextResponse.json(
      { error: "Managers can only schedule their own team members" },
      { status: 403 }
    );
  }

  // Conflict detection on same date & overlapping time range
  const sameDay = await prisma.workSchedule.findMany({
    where: {
      employeeId: data.employeeId,
      workDate: data.workDate,
      status: { not: "CANCELLED" },
    },
  });

  const conflict = sameDay.find((s) => {
    const sStart = timeToMinutes(s.startTime);
    const sEnd = timeToMinutes(s.endTime);
    return startMin < sEnd && endMin > sStart;
  });

  if (conflict) {
    return NextResponse.json(
      {
        error: `Schedule conflict: overlaps with ${conflict.shiftName} (${conflict.startTime}–${conflict.endTime}) on ${data.workDate}`,
      },
      { status: 409 }
    );
  }

  const schedule = await prisma.workSchedule.create({
    data: {
      employeeId: data.employeeId,
      createdById: session.userId,
      shiftName: data.shiftName,
      workDate: data.workDate,
      startTime: data.startTime,
      endTime: data.endTime,
      taskTitle: data.taskTitle || null,
      category: data.category,
      priority: data.priority,
      notes: data.notes || null,
    },
    include: {
      employee: { select: { id: true, fullName: true, employeeCode: true } },
    },
  });

  if (emp.userId) {
    await createNotification({
      userId: emp.userId,
      title: `Shift Scheduled: ${data.workDate}`,
      message: `${data.shiftName} (${data.startTime} - ${data.endTime})`,
      type: "info",
    });
  }

  await logActivity({
    userId: session.userId,
    action: "CREATE_SCHEDULE",
    entityType: "WorkSchedule",
    entityId: schedule.id,
  });

  return NextResponse.json({ schedule }, { status: 201 });
}
