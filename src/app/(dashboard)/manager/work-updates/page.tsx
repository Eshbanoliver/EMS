import { requirePageSession } from "@/lib/auth/server";
import { WorkUpdatesView } from "@/components/dashboard/work-updates-view";

export default async function ManagerWorkUpdatesPage() {
  await requirePageSession(["MANAGER", "SUPER_ADMIN", "ADMIN"]);
  return <WorkUpdatesView isAdmin={false} />;
}
