import { requirePageSession } from "@/lib/auth/server";
import { AttendanceWorkspace } from "@/components/attendance/attendance-workspace";

export default async function AdminAttendancePage() {
  await requirePageSession(["SUPER_ADMIN", "ADMIN"]);
  return <AttendanceWorkspace mode="admin" />;
}
