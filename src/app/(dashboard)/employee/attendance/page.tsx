import { requirePageSession } from "@/lib/auth/server";
import { AttendanceWorkspace } from "@/components/attendance/attendance-workspace";

export default async function EmployeeAttendancePage() {
  await requirePageSession(["EMPLOYEE"]);
  return <AttendanceWorkspace mode="employee" />;
}
