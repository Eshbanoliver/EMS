import { requirePageSession } from "@/lib/auth/server";
import { SchedulingWorkspace } from "@/components/schedules/scheduling-workspace";

export default async function ManagerSchedulingPage() {
  await requirePageSession(["MANAGER", "SUPER_ADMIN", "ADMIN"]);
  return <SchedulingWorkspace canManage />;
}
