import { requirePageSession } from "@/lib/auth/server";
import { SupportWorkspace } from "@/components/support/support-workspace";

export default async function TelemarketingSupportPage() {
  await requirePageSession(["TELEMARKETING"]);
  return <SupportWorkspace roleMode="telemarketing" />;
}
