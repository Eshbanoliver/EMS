import { requirePageSession } from "@/lib/auth/server";
import { ManagerDashboardView } from "@/components/dashboard/role-dashboards";

export default async function ManagerDashboardPage() {
  await requirePageSession(["MANAGER", "SUPER_ADMIN", "ADMIN"]);
  return <ManagerDashboardView />;
}
