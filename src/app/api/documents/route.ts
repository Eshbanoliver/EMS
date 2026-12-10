import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { putPrivateObject, validateUploadFile } from "@/lib/storage/adapter";
import { logActivity } from "@/lib/utils/audit";
import type { DocumentCategory, Prisma } from "@prisma/client";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const category = request.nextUrl.searchParams.get("category") || "";
  const where: Prisma.DocumentWhereInput = {};

  if (!isAdminRole(session.roleCode)) {
    where.OR = [
      { ownerId: session.userId },
      ...(session.employeeId ? [{ employeeId: session.employeeId }] : []),
      ...(session.clientId ? [{ clientId: session.clientId }] : []),
    ];
  }

  if (category && category !== "ALL") {
    where.category = category.toUpperCase() as DocumentCategory;
  }

  const documents = await prisma.document.findMany({
    where,
    include: {
      owner: { select: { id: true, fullName: true, roleCode: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ documents });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const formData = await request.formData();
  const file = formData.get("file");
  const categoryRaw = String(formData.get("category") || "OTHER").toUpperCase();
  const description = String(formData.get("description") || "").trim();
  const targetEmployeeId = formData.get("employeeId")
    ? String(formData.get("employeeId"))
    : session.employeeId;

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Please select a file" }, { status: 400 });
  }

  const maxSizeSetting = await prisma.systemSetting.findUnique({
    where: { key: "max_upload_size_mb" },
  });
  const maxMb = Number(maxSizeSetting?.value || process.env.MAX_UPLOAD_SIZE_MB || "10");

  const validation = validateUploadFile(file.name, file.type, file.size, maxMb);
  if (!validation.valid) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const allowedCategories = new Set([
    "PERSONAL",
    "CERTIFICATES",
    "CONTRACTS",
    "REPORTS",
    "INVOICE",
    "RECEIPT",
    "OTHER",
  ]);
  const category = (
    allowedCategories.has(categoryRaw) ? categoryRaw : "OTHER"
  ) as DocumentCategory;

  const buffer = Buffer.from(await file.arrayBuffer());
  const ownerFolder = session.authUserId || session.userId;
  const stored = await putPrivateObject({
    folder: `${ownerFolder}/documents`,
    originalName: file.name,
    mimeType: file.type,
    buffer,
  });

  const documentCode = `DOC-${Date.now()}`;
  const doc = await prisma.document.create({
    data: {
      documentCode,
      ownerId: session.userId,
      employeeId: isAdminRole(session.roleCode)
        ? targetEmployeeId || null
        : session.employeeId || null,
      clientId: session.clientId || null,
      fileName: file.name,
      originalName: file.name,
      mimeType: file.type || "application/octet-stream",
      fileSizeBytes: file.size,
      storageProvider: stored.provider,
      storageBucket: stored.storageBucket,
      storageKey: stored.storageKey,
      category,
      description: description || null,
    },
    include: {
      owner: { select: { id: true, fullName: true } },
    },
  });

  await logActivity({
    userId: session.userId,
    action: "UPLOAD_DOCUMENT",
    entityType: "Document",
    entityId: doc.id,
    details: { fileName: doc.originalName, sizeBytes: doc.fileSizeBytes },
  });

  return NextResponse.json({ document: doc }, { status: 201 });
}
