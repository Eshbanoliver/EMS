import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { z } from "zod";

const patchSchema = z.object({
  status: z
    .enum(["OPEN", "IN_PROGRESS", "WAITING_FOR_CUSTOMER", "RESOLVED", "CLOSED"])
    .optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
  assignedToId: z.string().optional().nullable(),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;
  const { id } = await context.params;

  const ticket = await prisma.supportTicket.findUnique({
    where: { id },
    include: {
      client: { select: { id: true, name: true, companyName: true } },
      lead: { select: { id: true, customerName: true, company: true } },
      createdByUser: { select: { id: true, fullName: true, roleCode: true } },
      assignedTo: { select: { id: true, fullName: true, roleCode: true } },
      messages: {
        where:
          session.roleCode === "CUSTOMER" ? { isInternalNote: false } : {},
        include: {
          sender: { select: { id: true, fullName: true, roleCode: true } },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!ticket) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }

  const canView =
    isAdminRole(session.roleCode) ||
    session.roleCode === "MANAGER" ||
    session.roleCode === "TELEMARKETING" ||
    ticket.createdByUserId === session.userId ||
    ticket.assignedToId === session.userId ||
    (session.clientId && ticket.clientId === session.clientId);

  if (!canView) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return NextResponse.json({ ticket });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;
  const { id } = await context.params;

  if (session.roleCode === "CUSTOMER") {
    return NextResponse.json(
      { error: "Customers cannot reassign or change ticket internals" },
      { status: 403 }
    );
  }

  const body = await request.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  const ticket = await prisma.supportTicket.update({
    where: { id },
    data: parsed.data,
  });

  return NextResponse.json({ ticket });
}
