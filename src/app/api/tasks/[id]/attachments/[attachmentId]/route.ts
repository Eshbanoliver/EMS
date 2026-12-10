import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { getPrivateObject } from "@/lib/storage/adapter";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string; attachmentId: string }> }
) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;
  const { id, attachmentId } = await context.params;

  const attachment = await prisma.taskAttachment.findFirst({
    where: { id: attachmentId, taskId: id },
    include: {
      task: {
        include: { assignedTo: { select: { reportingManagerId: true } } },
      },
    },
  });

  if (!attachment) {
    return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
  }

  const allowed =
    isAdminRole(session.roleCode) ||
    attachment.uploadedById === session.userId ||
    session.employeeId === attachment.task.assignedToId ||
    (session.roleCode === "MANAGER" &&
      session.employeeId &&
      (attachment.task.assignedById === session.employeeId ||
        attachment.task.assignedTo.reportingManagerId === session.employeeId));

  if (!allowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const buffer = await getPrivateObject("SUPABASE", attachment.storageKey);
    const inline = request.nextUrl.searchParams.get("inline") === "1";

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": attachment.mimeType || "application/octet-stream",
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${encodeURIComponent(attachment.fileName)}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    try {
      const buffer = await getPrivateObject("LOCAL", attachment.storageKey);
      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          "Content-Type": attachment.mimeType || "application/octet-stream",
          "Content-Disposition": `attachment; filename="${encodeURIComponent(attachment.fileName)}"`,
          "Cache-Control": "private, no-store",
        },
      });
    } catch {
      return NextResponse.json(
        { error: "Attachment file not found" },
        { status: 404 }
      );
    }
  }
}
