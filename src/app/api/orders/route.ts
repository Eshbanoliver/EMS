import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { orderSchema } from "@/lib/validations";
import { logActivity } from "@/lib/utils/audit";
import type { Prisma } from "@prisma/client";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const sp = request.nextUrl.searchParams;
  const status = sp.get("status") || "";
  const search = sp.get("search")?.trim() || "";
  const clientId = sp.get("clientId") || "";

  const where: Prisma.OrderWhereInput = {};
  if (session.roleCode === "CUSTOMER") {
    if (!session.clientId) return NextResponse.json({ orders: [] });
    where.clientId = session.clientId;
  } else if (session.roleCode === "EMPLOYEE" && session.employeeId) {
    where.assignedEmployeeId = session.employeeId;
  } else if (!isAdminRole(session.roleCode) && session.roleCode !== "MANAGER") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (status) where.status = status as Prisma.EnumOrderStatusFilter["equals"];
  if (clientId && session.roleCode !== "CUSTOMER") where.clientId = clientId;
  if (search) {
    where.OR = [
      { orderCode: { contains: search, mode: "insensitive" } },
      { title: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
    ];
  }

  const orders = await prisma.order.findMany({
    where,
    include: {
      client: { select: { id: true, clientCode: true, name: true, companyName: true } },
      assignedEmployee: { select: { id: true, fullName: true, employeeCode: true } },
      payments: { orderBy: { createdAt: "desc" } },
    },
    orderBy: { orderDate: "desc" },
  });

  return NextResponse.json({ orders });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth({ permission: "orders:write" });
  if (!auth.ok) return auth.response;

  const body = await request.json();
  const parsed = orderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid order payload" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const order = await prisma.$transaction(async (tx) => {
    const count = await tx.order.count();
    let num = count + 1;
    const year = new Date().getFullYear();
    let orderCode = `ORD-${year}-${String(num).padStart(3, "0")}`;
    while (await tx.order.findUnique({ where: { orderCode } })) {
      num += 1;
      orderCode = `ORD-${year}-${String(num).padStart(3, "0")}`;
    }

    return tx.order.create({
      data: {
        orderCode,
        clientId: data.clientId,
        assignedEmployeeId: data.assignedEmployeeId || null,
        title: data.title,
        description: data.description || null,
        orderValue: data.orderValue,
        deliveryDate: new Date(data.deliveryDate),
        status: data.status,
        progress: data.progress,
        remarks: data.remarks || null,
      },
      include: { client: true, assignedEmployee: true, payments: true },
    });
  });

  await logActivity({
    userId: auth.session.userId,
    action: "CREATE_ORDER",
    entityType: "Order",
    entityId: order.id,
  });

  return NextResponse.json({ order }, { status: 201 });
}
