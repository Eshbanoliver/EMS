import { requirePageSession } from "@/lib/auth/server";
import { CustomerProfileView } from "@/components/clients/customer-portal-views";

export default async function CustomerProfilePage() {
  await requirePageSession(["CUSTOMER"]);
  return <CustomerProfileView />;
}
