import { requirePageSession } from "@/lib/auth/server";
import { EmployeeProfileView } from "@/components/employees/employee-profile-view";

export default async function EmployeeProfilePage() {
  const session = await requirePageSession(["EMPLOYEE"]);
  if (!session.employeeId) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        No employee profile is linked to this account yet.
      </div>
    );
  }
  return <EmployeeProfileView employeeId={session.employeeId} isSelf />;
}
