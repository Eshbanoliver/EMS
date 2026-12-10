import { requirePageSession } from "@/lib/auth/server";
import { TelemarketingDashboardView } from "@/components/dashboard/role-dashboards";

export default async function TelemarketingDashboardPage() {
  await requirePageSession(["TELEMARKETING"]);
  return <TelemarketingDashboardView />;
}
