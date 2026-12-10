import { requirePageSession } from "@/lib/auth/server";
import { CustomerBillingView } from "@/components/clients/customer-portal-views";

export default async function CustomerBillingPage() {
  await requirePageSession(["CUSTOMER"]);
  return <CustomerBillingView />;
}
