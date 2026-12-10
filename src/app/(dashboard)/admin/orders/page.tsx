import { requirePageSession } from "@/lib/auth/server";
import { OrdersWorkspace } from "@/components/orders/orders-workspace";

export default async function AdminOrdersPage() {
  await requirePageSession(["SUPER_ADMIN", "ADMIN"]);
  return <OrdersWorkspace canManage />;
}
