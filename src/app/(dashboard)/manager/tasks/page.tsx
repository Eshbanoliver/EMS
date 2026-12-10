import { requirePageSession } from "@/lib/auth/server";
import { TasksWorkspace } from "@/components/tasks/tasks-workspace";

export default async function ManagerTasksPage() {
  await requirePageSession(["MANAGER", "SUPER_ADMIN", "ADMIN"]);
  return <TasksWorkspace mode="manager" />;
}
