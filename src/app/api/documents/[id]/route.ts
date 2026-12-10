import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { deletePrivateObject } from "@/lib/storage/adapter";
import { logActivity } from "@/lib/utils/audit";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;
  const { id } = await context.params;

  const doc = await prisma.document.findUnique({ where: { id } });
  if (!doc) {
    return NextResponse.json({ error: "Document not found" }, { status: 404 });
  }

  const canDelete =
    isAdminRole(session.roleCode) || doc.ownerId === session.userId;
  if (!canDelete) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await deletePrivateObject(
    doc.storageProvider,
    doc.storageKey,
    doc.storageBucket
  );
  await prisma.document.delete({ where: { id } });

  await logActivity({
    userId: session.userId,
    action: "DELETE_DOCUMENT",
    entityType: "Document",
    entityId: id,
  });

  return NextResponse.json({ success: true });
}
