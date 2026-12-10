import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { orderSchema } from "@/lib/validations";
import { logActivity } from "@/lib/utils/audit";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth({ permission: "orders:write" });
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  const body = await request.json();
  const parsed = orderSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  const d = parsed.data;
  const order = await prisma.order.update({
    where: { id },
    data: {
      title: d.title,
      description: d.description,
      orderValue: d.orderValue,
      assignedEmployeeId: d.assignedEmployeeId,
      deliveryDate: d.deliveryDate ? new Date(d.deliveryDate) : undefined,
      status: d.status,
      progress: d.progress,
      remarks: d.remarks,
    },
  });

  await logActivity({
    userId: auth.session.userId,
    action: "UPDATE_ORDER",
    entityType: "Order",
    entityId: id,
  });

  return NextResponse.json({ order });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth({ permission: "orders:write" });
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  await prisma.order.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
