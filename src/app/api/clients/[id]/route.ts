import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { clientSchema } from "@/lib/validations";
import { logActivity } from "@/lib/utils/audit";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  const { session } = auth;

  if (
    !isAdminRole(session.roleCode) &&
    session.roleCode !== "MANAGER" &&
    session.clientId !== id
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const client = await prisma.client.findUnique({
    where: { id },
    include: {
      assignedEmployee: { select: { id: true, fullName: true, email: true, phone: true } },
      orders: { include: { payments: true }, orderBy: { orderDate: "desc" } },
      feedbacks: { orderBy: { createdAt: "desc" } },
      documents: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!client) {
    return NextResponse.json({ error: "Client not found" }, { status: 404 });
  }

  const activityLogs = await prisma.activityLog.findMany({
    where: { entityType: "Client", entityId: id },
    orderBy: { createdAt: "desc" },
    take: 25,
  });

  return NextResponse.json({ client, activityLogs });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  const { session } = auth;

  const isAdmin = isAdminRole(session.roleCode);
  const isSelfCustomer = session.roleCode === "CUSTOMER" && session.clientId === id;
  if (!isAdmin && !isSelfCustomer) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const parsed = clientSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  const updateData = isAdmin
    ? parsed.data
    : {
        name: parsed.data.name,
        phone: parsed.data.phone,
        address: parsed.data.address,
      };

  const client = await prisma.client.update({
    where: { id },
    data: updateData,
  });

  await logActivity({
    userId: session.userId,
    action: "UPDATE_CLIENT",
    entityType: "Client",
    entityId: id,
  });

  return NextResponse.json({ client });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth({ permission: "clients:write" });
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  const client = await prisma.client.update({
    where: { id },
    data: { status: "ARCHIVED" },
  });

  await logActivity({
    userId: auth.session.userId,
    action: "ARCHIVE_CLIENT",
    entityType: "Client",
    entityId: id,
  });

  return NextResponse.json({ client });
}
