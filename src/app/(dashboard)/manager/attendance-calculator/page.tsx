import { requirePageSession } from "@/lib/auth/server";
import { AttendanceCalculatorView } from "@/components/attendance/attendance-calculator-view";

export default async function ManagerAttendanceCalculatorPage() {
  await requirePageSession(["MANAGER", "SUPER_ADMIN", "ADMIN"]);
  return <AttendanceCalculatorView />;
}
