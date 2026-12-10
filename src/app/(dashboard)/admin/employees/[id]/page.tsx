import { requirePageSession } from "@/lib/auth/server";
import { EmployeeProfileView } from "@/components/employees/employee-profile-view";

export default async function AdminEmployeeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePageSession(["SUPER_ADMIN", "ADMIN"]);
  const { id } = await params;
  return <EmployeeProfileView employeeId={id} isAdmin />;
}
