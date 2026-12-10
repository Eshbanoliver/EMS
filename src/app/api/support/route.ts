import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { supportTicketSchema } from "@/lib/validations";
import { createNotification, logActivity } from "@/lib/utils/audit";
import type { Prisma } from "@prisma/client";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const status = request.nextUrl.searchParams.get("status") || "";
  const where: Prisma.SupportTicketWhereInput = {};

  if (session.roleCode === "CUSTOMER") {
    where.OR = [
      { createdByUserId: session.userId },
      ...(session.clientId ? [{ clientId: session.clientId }] : []),
    ];
  } else if (session.roleCode === "EMPLOYEE") {
    where.OR = [
      { createdByUserId: session.userId },
      { assignedToId: session.userId },
    ];
  } else if (session.roleCode === "TELEMARKETING") {
    where.OR = [
      { createdByUserId: session.userId },
      { assignedToId: session.userId },
      { leadId: { not: null } },
      { category: "telemarketing" },
    ];
  } else if (!isAdminRole(session.roleCode) && session.roleCode !== "MANAGER") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (status) where.status = status as Prisma.EnumTicketStatusFilter["equals"];

  const tickets = await prisma.supportTicket.findMany({
    where,
    include: {
      client: { select: { id: true, clientCode: true, name: true, companyName: true } },
      lead: { select: { id: true, leadCode: true, customerName: true, company: true } },
      createdByUser: { select: { id: true, fullName: true, roleCode: true } },
      assignedTo: { select: { id: true, fullName: true, roleCode: true } },
      _count: { select: { messages: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  return NextResponse.json({ tickets });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const body = await request.json();
  const parsed = supportTicketSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid support ticket" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const ticket = await prisma.$transaction(async (tx) => {
    const count = await tx.supportTicket.count();
    let num = count + 1;
    let ticketCode = `TKT-${String(num).padStart(4, "0")}`;
    while (await tx.supportTicket.findUnique({ where: { ticketCode } })) {
      num += 1;
      ticketCode = `TKT-${String(num).padStart(4, "0")}`;
    }

    const created = await tx.supportTicket.create({
      data: {
        ticketCode,
        clientId: session.clientId || d.clientId || null,
        leadId: d.leadId || null,
        createdByUserId: session.userId,
        assignedToId: d.assignedToId || null,
        subject: d.subject,
        description: d.description,
        category: d.category,
        priority: d.priority,
        preferredCallTime: d.preferredCallTime ? new Date(d.preferredCallTime) : null,
      },
    });

    await tx.ticketMessage.create({
      data: {
        ticketId: created.id,
        senderId: session.userId,
        message: d.description,
        isInternalNote: false,
      },
    });

    return created;
  });

  if (ticket.assignedToId) {
    await createNotification({
      userId: ticket.assignedToId,
      title: `New Support Ticket: ${ticket.ticketCode}`,
      message: ticket.subject,
      type: "info",
    });
  }

  await logActivity({
    userId: session.userId,
    action: "CREATE_TICKET",
    entityType: "SupportTicket",
    entityId: ticket.id,
  });

  return NextResponse.json({ ticket }, { status: 201 });
}
