import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { leadSchema } from "@/lib/validations";
import { logActivity } from "@/lib/utils/audit";
import type { Prisma } from "@prisma/client";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;

  if (
    !isAdminRole(session.roleCode) &&
    session.roleCode !== "MANAGER" &&
    session.roleCode !== "TELEMARKETING"
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const status = request.nextUrl.searchParams.get("status") || "";
  const search = request.nextUrl.searchParams.get("search")?.trim() || "";

  const where: Prisma.LeadWhereInput = {};
  if (session.roleCode === "TELEMARKETING" && session.employeeId) {
    where.assignedToId = session.employeeId;
  }
  if (status) where.status = status as Prisma.EnumLeadStatusFilter["equals"];
  if (search) {
    where.OR = [
      { leadCode: { contains: search, mode: "insensitive" } },
      { customerName: { contains: search, mode: "insensitive" } },
      { company: { contains: search, mode: "insensitive" } },
      { phone: { contains: search, mode: "insensitive" } },
    ];
  }

  const [leads, callLogs] = await Promise.all([
    prisma.lead.findMany({
      where,
      include: {
        assignedTo: { select: { id: true, fullName: true, employeeCode: true } },
        callLogs: { orderBy: { calledAt: "desc" }, take: 5 },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.callLog.findMany({
      where:
        session.roleCode === "TELEMARKETING" && session.employeeId
          ? { callerId: session.employeeId }
          : {},
      include: {
        lead: { select: { id: true, leadCode: true, customerName: true, company: true } },
        caller: { select: { id: true, fullName: true } },
      },
      orderBy: { calledAt: "desc" },
      take: 50,
    }),
  ]);

  const totalLeads = leads.length;
  const convertedCount = leads.filter((l) => l.status === "CONVERTED").length;
  const conversionRate =
    totalLeads > 0 ? Math.round((convertedCount / totalLeads) * 1000) / 10 : 0;

  return NextResponse.json({
    leads,
    callLogs,
    metrics: {
      totalLeads,
      convertedCount,
      conversionRate,
      followUpsCount: leads.filter((l) => l.status === "FOLLOW_UP").length,
      interestedCount: leads.filter((l) => l.status === "INTERESTED").length,
      totalCalls: callLogs.length,
    },
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;

  if (
    !isAdminRole(session.roleCode) &&
    session.roleCode !== "MANAGER" &&
    session.roleCode !== "TELEMARKETING"
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const parsed = leadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid lead payload" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const lead = await prisma.$transaction(async (tx) => {
    const count = await tx.lead.count();
    let num = count + 1;
    let leadCode = `L-${String(num).padStart(3, "0")}`;
    while (await tx.lead.findUnique({ where: { leadCode } })) {
      num += 1;
      leadCode = `L-${String(num).padStart(3, "0")}`;
    }

    return tx.lead.create({
      data: {
        leadCode,
        customerName: data.customerName,
        company: data.company,
        phone: data.phone,
        email: data.email || null,
        source: data.source,
        assignedToId: data.assignedToId || session.employeeId || null,
        status: data.status,
        estimatedValue: data.estimatedValue,
        nextFollowUp: data.nextFollowUp ? new Date(data.nextFollowUp) : null,
        notes: data.notes || null,
      },
    });
  });

  await logActivity({
    userId: session.userId,
    action: "CREATE_LEAD",
    entityType: "Lead",
    entityId: lead.id,
  });

  return NextResponse.json({ lead }, { status: 201 });
}
