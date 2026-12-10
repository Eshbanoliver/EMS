import { requirePageSession } from "@/lib/auth/server";
import { SettingsWorkspace } from "@/components/settings/settings-workspace";

export default async function AdminSettingsPage() {
  await requirePageSession(["SUPER_ADMIN", "ADMIN"]);
  return <SettingsWorkspace />;
}
