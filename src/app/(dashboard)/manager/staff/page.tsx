import { requirePageSession } from "@/lib/auth/server";
import { AttendanceWorkspace } from "@/components/attendance/attendance-workspace";

export default async function ManagerStaffPage() {
  await requirePageSession(["MANAGER", "SUPER_ADMIN", "ADMIN"]);
  return <AttendanceWorkspace mode="manager" />;
}
