import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { putPrivateObject, validateUploadFile } from "@/lib/storage/adapter";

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

  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "File is required" }, { status: 400 });
  }

  const validation = validateUploadFile(file.name, file.type, file.size);
  if (!validation.valid) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const ownerFolder = session.authUserId || session.userId;
  const stored = await putPrivateObject({
    folder: `${ownerFolder}/tasks/${task.taskCode}`,
    originalName: file.name,
    mimeType: file.type,
    buffer,
  });

  const attachment = await prisma.taskAttachment.create({
    data: {
      taskId: id,
      uploadedById: session.userId,
      fileName: file.name,
      mimeType: file.type || "application/octet-stream",
      fileSize: file.size,
      storageKey: stored.storageKey,
    },
    include: { uploadedBy: { select: { id: true, fullName: true } } },
  });

  return NextResponse.json({ attachment }, { status: 201 });
}
