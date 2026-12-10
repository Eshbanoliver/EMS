import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { createTaskSchema } from "@/lib/validations";
import { computeEffectiveTaskStatus } from "@/lib/calculations/timesheet";
import { createNotification, logActivity } from "@/lib/utils/audit";
import type { Prisma } from "@prisma/client";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const sp = request.nextUrl.searchParams;
  const status = sp.get("status") || "";
  const priority = sp.get("priority") || "";
  const employeeId = sp.get("employeeId") || "";
  const from = sp.get("from") || "";
  const to = sp.get("to") || "";

  // Auto-mark overdue tasks in DB before querying
  const now = new Date();
  await prisma.task.updateMany({
    where: {
      deliveryDeadline: { lt: now },
      status: { in: ["NOT_STARTED", "PENDING", "ACCEPTED", "IN_PROGRESS", "UNDER_REVIEW"] },
    },
    data: { status: "OVERDUE" },
  });

  const where: Prisma.TaskWhereInput = {};
  if (!isAdminRole(session.roleCode)) {
    if (session.roleCode === "MANAGER" && session.employeeId) {
      where.OR = [
        { assignedById: session.employeeId },
        { assignedTo: { reportingManagerId: session.employeeId } },
        { assignedToId: session.employeeId },
      ];
    } else if (session.employeeId) {
      where.assignedToId = session.employeeId;
    } else {
      return NextResponse.json({ tasks: [] });
    }
  }

  if (status) where.status = status as Prisma.EnumTaskStatusFilter["equals"];
  if (priority) where.priority = priority as Prisma.EnumTaskPriorityFilter["equals"];
  if (employeeId) where.assignedToId = employeeId;
  if (from || to) {
    where.deliveryDeadline = {
      ...(from ? { gte: new Date(from) } : {}),
      ...(to ? { lte: new Date(to + "T23:59:59Z") } : {}),
    };
  }

  const tasks = await prisma.task.findMany({
    where,
    include: {
      assignedTo: { select: { id: true, employeeCode: true, fullName: true, department: { select: { name: true } } } },
      assignedBy: { select: { id: true, employeeCode: true, fullName: true } },
      _count: { select: { comments: true, attachments: true } },
    },
    orderBy: [{ deliveryDeadline: "asc" }, { createdAt: "desc" }],
  });

  const normalized = tasks.map((t) => ({
    ...t,
    status: computeEffectiveTaskStatus(t.status, t.deliveryDeadline, now),
  }));

  return NextResponse.json({ tasks: normalized });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth({ permission: "tasks:create" });
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const body = await request.json();
  const parsed = createTaskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid task payload" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const assignee = await prisma.employee.findUnique({
    where: { id: data.assignedToId },
    select: { id: true, userId: true, reportingManagerId: true, fullName: true },
  });
  if (!assignee) {
    return NextResponse.json({ error: "Assigned employee not found" }, { status: 404 });
  }

  if (
    session.roleCode === "MANAGER" &&
    session.employeeId &&
    assignee.reportingManagerId !== session.employeeId &&
    assignee.id !== session.employeeId
  ) {
    return NextResponse.json(
      { error: "Managers can only assign tasks to their own team members" },
      { status: 403 }
    );
  }

  const task = await prisma.$transaction(async (tx) => {
    const count = await tx.task.count();
    let codeNum = count + 1;
    let taskCode = `TSK-${String(codeNum).padStart(4, "0")}`;
    while (await tx.task.findUnique({ where: { taskCode } })) {
      codeNum += 1;
      taskCode = `TSK-${String(codeNum).padStart(4, "0")}`;
    }

    return tx.task.create({
      data: {
        taskCode,
        title: data.title,
        description: data.description || null,
        category: data.category,
        tags: data.tags,
        assignedToId: data.assignedToId,
        assignedById: session.employeeId || null,
        createdByUserId: session.userId,
        priority: data.priority,
        status: "PENDING",
        deliveryDeadline: new Date(data.deliveryDeadline),
        estimatedHours: data.estimatedHours ?? null,
        managerComments: data.managerComments || null,
      },
      include: {
        assignedTo: { select: { id: true, fullName: true, employeeCode: true } },
        assignedBy: { select: { id: true, fullName: true } },
      },
    });
  });

  if (assignee.userId) {
    await createNotification({
      userId: assignee.userId,
      title: `New Task Assigned: ${task.taskCode}`,
      message: `${task.title} (Priority: ${task.priority})`,
      type: "info",
      link: "/employee/tasks",
    });
  }

  await logActivity({
    userId: session.userId,
    action: "CREATE_TASK",
    entityType: "Task",
    entityId: task.id,
    details: { taskCode: task.taskCode, assignedToId: data.assignedToId },
  });

  return NextResponse.json({ task }, { status: 201 });
}
