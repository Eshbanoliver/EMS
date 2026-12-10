import { requirePageSession } from "@/lib/auth/server";
import { TimesheetWorkspace } from "@/components/timesheets/timesheet-workspace";

export default async function EmployeeTimesheetPage() {
  await requirePageSession(["EMPLOYEE"]);
  return <TimesheetWorkspace isReviewer={false} />;
}
