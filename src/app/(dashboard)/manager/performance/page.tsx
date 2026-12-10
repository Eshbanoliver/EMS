import { requirePageSession } from "@/lib/auth/server";
import { ReportsWorkspace } from "@/components/reports/reports-workspace";

export default async function ManagerPerformancePage() {
  await requirePageSession(["MANAGER", "SUPER_ADMIN", "ADMIN"]);
  return <ReportsWorkspace isAdmin={false} />;
}
