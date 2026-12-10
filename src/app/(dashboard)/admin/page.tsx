import { requirePageSession } from "@/lib/auth/server";
import { AdminDashboardView } from "@/components/dashboard/admin-dashboard-view";

export default async function AdminDashboardPage() {
  await requirePageSession(["SUPER_ADMIN", "ADMIN"]);
  return <AdminDashboardView />;
}
