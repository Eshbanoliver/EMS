import { requirePageSession } from "@/lib/auth/server";
import { SupportWorkspace } from "@/components/support/support-workspace";

export default async function EmployeeCustomerServicePage() {
  await requirePageSession(["EMPLOYEE"]);
  return <SupportWorkspace roleMode="staff" />;
}
