import { requirePageSession } from "@/lib/auth/server";
import { EmployeeDashboardView } from "@/components/dashboard/role-dashboards";

export default async function EmployeeDashboardPage() {
  await requirePageSession(["EMPLOYEE"]);
  return <EmployeeDashboardView />;
}
