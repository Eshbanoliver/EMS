import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { clientSchema } from "@/lib/validations";
import { logActivity } from "@/lib/utils/audit";
import type { Prisma } from "@prisma/client";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;

  if (!isAdminRole(session.roleCode) && session.roleCode !== "MANAGER" && session.roleCode !== "CUSTOMER") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const sp = request.nextUrl.searchParams;
  const search = sp.get("search")?.trim() || "";
  const status = sp.get("status") || "";

  const where: Prisma.ClientWhereInput = {};
  if (session.roleCode === "CUSTOMER") {
    if (!session.clientId) return NextResponse.json({ clients: [] });
    where.id = session.clientId;
  }
  if (status) where.status = status as Prisma.EnumClientStatusFilter["equals"];
  if (search) {
    where.OR = [
      { clientCode: { contains: search, mode: "insensitive" } },
      { name: { contains: search, mode: "insensitive" } },
      { companyName: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
    ];
  }

  const clients = await prisma.client.findMany({
    where,
    include: {
      assignedEmployee: { select: { id: true, fullName: true, employeeCode: true } },
      orders: {
        include: { payments: true },
        orderBy: { orderDate: "desc" },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const enriched = clients.map((c) => {
    const totalRevenue = c.orders.reduce((sum, o) => sum + o.orderValue, 0);
    const totalPaid = c.orders.reduce(
      (sum, o) =>
        sum +
        o.payments
          .filter((p) => p.status === "PAID")
          .reduce((ps, p) => ps + p.amount, 0),
      0
    );
    const pendingAmount = Math.max(0, totalRevenue - totalPaid);
    return {
      ...c,
      ordersCount: c.orders.length,
      totalRevenue,
      totalPaid,
      pendingAmount,
      lastOrderDate: c.orders[0]?.orderDate ?? null,
    };
  });

  return NextResponse.json({ clients: enriched });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth({ permission: "clients:write" });
  if (!auth.ok) return auth.response;

  const body = await request.json();
  const parsed = clientSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid client payload" },
      { status: 400 }
    );
  }

  const client = await prisma.$transaction(async (tx) => {
    const count = await tx.client.count();
    let num = count + 1;
    let clientCode = `CLT-${String(num).padStart(3, "0")}`;
    while (await tx.client.findUnique({ where: { clientCode } })) {
      num += 1;
      clientCode = `CLT-${String(num).padStart(3, "0")}`;
    }

    return tx.client.create({
      data: {
        clientCode,
        name: parsed.data.name,
        companyName: parsed.data.companyName,
        email: parsed.data.email.toLowerCase(),
        phone: parsed.data.phone,
        address: parsed.data.address || null,
        serviceDetails: parsed.data.serviceDetails || null,
        assignedEmployeeId: parsed.data.assignedEmployeeId || null,
        status: parsed.data.status,
        notes: parsed.data.notes || null,
      },
    });
  });

  await logActivity({
    userId: auth.session.userId,
    action: "CREATE_CLIENT",
    entityType: "Client",
    entityId: client.id,
  });

  return NextResponse.json({ client }, { status: 201 });
}
