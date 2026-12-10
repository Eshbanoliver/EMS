import { requirePageSession } from "@/lib/auth/server";
import { SupportWorkspace } from "@/components/support/support-workspace";

export default async function CustomerSupportPage() {
  await requirePageSession(["CUSTOMER"]);
  return <SupportWorkspace roleMode="customer" />;
}
