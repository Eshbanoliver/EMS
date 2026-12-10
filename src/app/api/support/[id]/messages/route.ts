import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { ticketMessageSchema } from "@/lib/validations";
import { createNotification } from "@/lib/utils/audit";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;
  const { id } = await context.params;

  const ticket = await prisma.supportTicket.findUnique({ where: { id } });
  if (!ticket) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }

  const canReply =
    isAdminRole(session.roleCode) ||
    session.roleCode === "MANAGER" ||
    session.roleCode === "TELEMARKETING" ||
    ticket.createdByUserId === session.userId ||
    ticket.assignedToId === session.userId ||
    (session.clientId && ticket.clientId === session.clientId);

  if (!canReply) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const parsed = ticketMessageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  // Customers cannot post internal notes
  const isInternalNote =
    session.roleCode === "CUSTOMER" ? false : parsed.data.isInternalNote;

  const msg = await prisma.ticketMessage.create({
    data: {
      ticketId: id,
      senderId: session.userId,
      message: parsed.data.message,
      isInternalNote,
    },
    include: {
      sender: { select: { id: true, fullName: true, roleCode: true } },
    },
  });

  if (session.roleCode === "CUSTOMER" && ticket.assignedToId) {
    await createNotification({
      userId: ticket.assignedToId,
      title: `Customer Reply on ${ticket.ticketCode}`,
      message: parsed.data.message.slice(0, 120),
      type: "info",
    });
  } else if (session.roleCode !== "CUSTOMER" && !isInternalNote) {
    await createNotification({
      userId: ticket.createdByUserId,
      title: `Support Update on ${ticket.ticketCode}`,
      message: parsed.data.message.slice(0, 120),
      type: "info",
    });
  }

  return NextResponse.json({ message: msg }, { status: 201 });
}
