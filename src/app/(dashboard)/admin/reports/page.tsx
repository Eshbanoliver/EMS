import { requirePageSession } from "@/lib/auth/server";
import { ReportsWorkspace } from "@/components/reports/reports-workspace";

export default async function AdminReportsPage() {
  await requirePageSession(["SUPER_ADMIN", "ADMIN"]);
  return <ReportsWorkspace isAdmin />;
}
