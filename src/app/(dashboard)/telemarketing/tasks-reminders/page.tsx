import { requirePageSession } from "@/lib/auth/server";
import { TelemarketingWorkspace } from "@/components/crm/telemarketing-workspace";

export default async function TelemarketingTasksRemindersPage() {
  await requirePageSession(["TELEMARKETING"]);
  return <TelemarketingWorkspace view="reminders" />;
}
