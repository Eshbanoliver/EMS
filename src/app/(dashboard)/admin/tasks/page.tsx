import { requirePageSession } from "@/lib/auth/server";
import { TasksWorkspace } from "@/components/tasks/tasks-workspace";

export default async function AdminTasksPage() {
  await requirePageSession(["SUPER_ADMIN", "ADMIN"]);
  return <TasksWorkspace mode="admin" />;
}
