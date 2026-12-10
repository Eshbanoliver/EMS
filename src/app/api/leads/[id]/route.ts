import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { leadSchema } from "@/lib/validations";
import { logActivity } from "@/lib/utils/audit";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;
  const { id } = await context.params;

  const existing = await prisma.lead.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Lead not found" }, { status: 404 });
  }

  const canManage =
    isAdminRole(session.roleCode) ||
    session.roleCode === "MANAGER" ||
    (session.roleCode === "TELEMARKETING" && existing.assignedToId === session.employeeId);

  if (!canManage) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const parsed = leadSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  const d = parsed.data;
  const lead = await prisma.lead.update({
    where: { id },
    data: {
      customerName: d.customerName,
      company: d.company,
      phone: d.phone,
      email: d.email || undefined,
      source: d.source,
      assignedToId: d.assignedToId,
      status: d.status,
      estimatedValue: d.estimatedValue,
      lastContactDate: d.status ? new Date() : undefined,
      nextFollowUp: d.nextFollowUp ? new Date(d.nextFollowUp) : undefined,
      notes: d.notes,
    },
  });

  await logActivity({
    userId: session.userId,
    action: "UPDATE_LEAD",
    entityType: "Lead",
    entityId: id,
    details: { status: lead.status },
  });

  return NextResponse.json({ lead });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth({ roles: ["SUPER_ADMIN", "ADMIN", "MANAGER"] });
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  await prisma.lead.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
