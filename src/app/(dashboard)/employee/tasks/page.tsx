import { requirePageSession } from "@/lib/auth/server";
import { TasksWorkspace } from "@/components/tasks/tasks-workspace";

export default async function EmployeeTasksPage() {
  await requirePageSession(["EMPLOYEE"]);
  return <TasksWorkspace mode="employee" />;
}
