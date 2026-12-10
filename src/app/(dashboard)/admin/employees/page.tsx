import { requirePageSession } from "@/lib/auth/server";
import { EmployeesManager } from "@/components/employees/employees-manager";

export default async function AdminEmployeesPage() {
  await requirePageSession(["SUPER_ADMIN", "ADMIN"]);
  return <EmployeesManager canWrite />;
}
