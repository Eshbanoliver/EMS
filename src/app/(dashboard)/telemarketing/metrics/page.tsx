import { requirePageSession } from "@/lib/auth/server";
import { TelemarketingWorkspace } from "@/components/crm/telemarketing-workspace";

export default async function TelemarketingMetricsPage() {
  await requirePageSession(["TELEMARKETING"]);
  return <TelemarketingWorkspace view="metrics" />;
}
