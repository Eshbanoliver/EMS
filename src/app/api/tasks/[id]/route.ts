import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { updateTaskSchema } from "@/lib/validations";
import { createNotification, logActivity } from "@/lib/utils/audit";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;
  const { id } = await context.params;

  const task = await prisma.task.findUnique({
    where: { id },
    include: {
      assignedTo: { select: { id: true, employeeCode: true, fullName: true, reportingManagerId: true } },
      assignedBy: { select: { id: true, employeeCode: true, fullName: true } },
      comments: {
        include: { author: { select: { id: true, fullName: true, roleCode: true } } },
        orderBy: { createdAt: "asc" },
      },
      attachments: {
        include: { uploadedBy: { select: { id: true, fullName: true } } },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!task) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  const isAdmin = isAdminRole(session.roleCode);
  const isAssignee = session.employeeId === task.assignedToId;
  const isManager =
    session.roleCode === "MANAGER" &&
    session.employeeId &&
    (task.assignedById === session.employeeId ||
      task.assignedTo.reportingManagerId === session.employeeId);

  if (!isAdmin && !isAssignee && !isManager) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return NextResponse.json({ task });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;
  const { id } = await context.params;

  const existing = await prisma.task.findUnique({
    where: { id },
    include: {
      assignedTo: { select: { id: true, userId: true, reportingManagerId: true } },
      assignedBy: { select: { id: true, userId: true } },
    },
  });
  if (!existing) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  const isAdmin = isAdminRole(session.roleCode);
  const isAssignee = session.employeeId === existing.assignedToId;
  const isManager =
    session.roleCode === "MANAGER" &&
    session.employeeId &&
    (existing.assignedById === session.employeeId ||
      existing.assignedTo.reportingManagerId === session.employeeId);

  if (!isAdmin && !isAssignee && !isManager) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const parsed = updateTaskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid payload" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const updateData: Record<string, unknown> = {};

  if (data.action === "ACCEPT" && (isAssignee || isAdmin)) {
    updateData.status = "ACCEPTED";
    updateData.acceptedAt = existing.acceptedAt || new Date();
    if (data.deliveryDeadline) {
      updateData.deliveryDeadline = new Date(data.deliveryDeadline);
    }
  } else if (data.action === "SUBMIT" && (isAssignee || isAdmin)) {
    updateData.status = "UNDER_REVIEW";
    updateData.progress = 100;
    if (data.employeeComments !== undefined) {
      updateData.employeeComments = data.employeeComments;
    }
  } else if (data.action === "APPROVE" && (isManager || isAdmin)) {
    updateData.status = "COMPLETED";
    updateData.progress = 100;
    updateData.completedAt = new Date();
    if (data.managerComments !== undefined) {
      updateData.managerComments = data.managerComments;
    }
  } else if (data.action === "REQUEST_REVISION" && (isManager || isAdmin)) {
    updateData.status = "IN_PROGRESS";
    updateData.completedAt = null;
    if (data.managerComments) {
      updateData.managerComments = data.managerComments;
    }
  } else {
    if (isAdmin || isManager) {
      if (data.title !== undefined) updateData.title = data.title;
      if (data.description !== undefined) updateData.description = data.description;
      if (data.category !== undefined) updateData.category = data.category;
      if (data.tags !== undefined) updateData.tags = data.tags;
      if (data.assignedToId !== undefined) updateData.assignedToId = data.assignedToId;
      if (data.priority !== undefined) updateData.priority = data.priority;
      if (data.deliveryDeadline !== undefined) {
        updateData.deliveryDeadline = new Date(data.deliveryDeadline);
      }
      if (data.managerComments !== undefined) {
        updateData.managerComments = data.managerComments;
      }
      if (data.status !== undefined) {
        updateData.status = data.status;
        if (data.status === "COMPLETED") {
          updateData.progress = 100;
          updateData.completedAt = new Date();
        }
      }
    }

    if (data.progress !== undefined && (isAssignee || isManager || isAdmin)) {
      updateData.progress = data.progress;
      if (!updateData.status) {
        if (data.progress === 100) {
          updateData.status = isManager || isAdmin ? "COMPLETED" : "UNDER_REVIEW";
          if (isManager || isAdmin) updateData.completedAt = new Date();
        } else if (data.progress > 0 && (existing.status === "NOT_STARTED" || existing.status === "PENDING" || existing.status === "ACCEPTED")) {
          updateData.status = "IN_PROGRESS";
          if (!existing.acceptedAt) updateData.acceptedAt = new Date();
        }
      }
    }

    if (data.employeeComments !== undefined && isAssignee) {
      updateData.employeeComments = data.employeeComments;
    }
  }

  const updated = await prisma.task.update({
    where: { id },
    data: updateData,
    include: {
      assignedTo: { select: { id: true, employeeCode: true, fullName: true } },
      assignedBy: { select: { id: true, fullName: true } },
    },
  });

  if (data.action === "SUBMIT" && existing.assignedBy?.userId) {
    await createNotification({
      userId: existing.assignedBy.userId,
      title: `Task Submitted for Review: ${updated.taskCode}`,
      message: `${updated.title} was submitted by ${updated.assignedTo.fullName}.`,
      type: "info",
      link: "/manager/tasks",
    });
  } else if (
    (data.action === "APPROVE" || data.action === "REQUEST_REVISION") &&
    existing.assignedTo.userId
  ) {
    await createNotification({
      userId: existing.assignedTo.userId,
      title:
        data.action === "APPROVE"
          ? `Task Approved: ${updated.taskCode}`
          : `Revision Requested: ${updated.taskCode}`,
      message: updated.title,
      type: data.action === "APPROVE" ? "success" : "warning",
      link: "/employee/tasks",
    });
  }

  await logActivity({
    userId: session.userId,
    action: data.action ? `TASK_${data.action}` : "UPDATE_TASK",
    entityType: "Task",
    entityId: id,
    details: { status: updated.status, progress: updated.progress },
  });

  return NextResponse.json({ task: updated });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth({ permission: "tasks:create" });
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  await prisma.task.delete({ where: { id } });
  await logActivity({
    userId: auth.session.userId,
    action: "DELETE_TASK",
    entityType: "Task",
    entityId: id,
  });

  return NextResponse.json({ success: true });
}
