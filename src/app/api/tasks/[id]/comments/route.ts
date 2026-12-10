import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { z } from "zod";

const schema = z.object({
  content: z.string().trim().min(1, "Comment cannot be empty"),
  isRevisionRequest: z.boolean().optional().default(false),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;
  const { id } = await context.params;

  const task = await prisma.task.findUnique({
    where: { id },
    include: { assignedTo: { select: { reportingManagerId: true } } },
  });
  if (!task) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  const allowed =
    isAdminRole(session.roleCode) ||
    session.employeeId === task.assignedToId ||
    (session.roleCode === "MANAGER" &&
      session.employeeId &&
      (task.assignedById === session.employeeId ||
        task.assignedTo.reportingManagerId === session.employeeId));

  if (!allowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  const comment = await prisma.taskComment.create({
    data: {
      taskId: id,
      authorId: session.userId,
      content: parsed.data.content,
      isRevisionRequest: parsed.data.isRevisionRequest,
    },
    include: {
      author: { select: { id: true, fullName: true, roleCode: true } },
    },
  });

  return NextResponse.json({ comment }, { status: 201 });
}
