import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { paymentSchema } from "@/lib/validations";
import { logActivity } from "@/lib/utils/audit";

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const body = await request.json();
  const parsed = paymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid payment data" },
      { status: 400 }
    );
  }

  const order = await prisma.order.findUnique({
    where: { id: parsed.data.orderId },
    select: { id: true, clientId: true },
  });
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  const isAllowed =
    isAdminRole(session.roleCode) ||
    session.roleCode === "MANAGER" ||
    (session.roleCode === "CUSTOMER" && session.clientId === order.clientId);

  if (!isAllowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const payment = await prisma.payment.create({
    data: {
      orderId: parsed.data.orderId,
      amount: parsed.data.amount,
      paymentMethod: parsed.data.paymentMethod,
      status: parsed.data.status,
      paidAt: parsed.data.status === "PAID" ? new Date() : null,
      transactionRef:
        parsed.data.transactionRef || `TXN-${Date.now().toString().slice(-8)}`,
      notes: parsed.data.notes || null,
    },
  });

  await logActivity({
    userId: session.userId,
    action: "RECORD_PAYMENT",
    entityType: "Payment",
    entityId: payment.id,
    details: { orderId: order.id, amount: payment.amount },
  });

  return NextResponse.json({ payment }, { status: 201 });
}
