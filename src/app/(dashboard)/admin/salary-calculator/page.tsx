import { requirePageSession } from "@/lib/auth/server";
import { SalaryPayrollView } from "@/components/payroll/salary-payroll-view";

export default async function AdminSalaryCalculatorPage() {
  await requirePageSession(["SUPER_ADMIN", "ADMIN"]);
  return <SalaryPayrollView isAdmin />;
}
