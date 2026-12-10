import { requirePageSession } from "@/lib/auth/server";
import { WorkUpdatesView } from "@/components/dashboard/work-updates-view";

export default async function AdminWorkUpdatesPage() {
  await requirePageSession(["SUPER_ADMIN", "ADMIN"]);
  return <WorkUpdatesView isAdmin />;
}
