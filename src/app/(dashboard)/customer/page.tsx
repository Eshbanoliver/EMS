import { requirePageSession } from "@/lib/auth/server";
import { CustomerDashboardView } from "@/components/dashboard/role-dashboards";

export default async function CustomerDashboardPage() {
  await requirePageSession(["CUSTOMER"]);
  return <CustomerDashboardView />;
}
