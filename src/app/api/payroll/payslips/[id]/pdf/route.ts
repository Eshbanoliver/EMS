import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { generatePayslipPdfBuffer } from "@/lib/exports/export";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;
  const { id } = await context.params;

  const payslip = await prisma.payslip.findUnique({
    where: { id },
    include: {
      employee: {
        select: {
          id: true,
          employeeCode: true,
          fullName: true,
          designation: true,
          department: { select: { name: true } },
        },
      },
    },
  });

  if (!payslip) {
    return NextResponse.json({ error: "Payslip not found" }, { status: 404 });
  }

  if (!isAdminRole(session.roleCode) && session.employeeId !== payslip.employeeId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const pdfBuffer = generatePayslipPdfBuffer({
    employeeCode: payslip.employee.employeeCode,
    employeeName: payslip.employee.fullName,
    department: payslip.employee.department.name,
    designation: payslip.employee.designation,
    month: payslip.month,
    year: payslip.year,
    baseSalary: payslip.baseSalary,
    workingDays: payslip.workingDays,
    presentDays: payslip.presentDays,
    lateDays: payslip.lateDays,
    halfDays: payslip.halfDays,
    absentDays: payslip.absentDays,
    unpaidLeaveDays: payslip.unpaidLeaveDays,
    overtimeHours: payslip.overtimeHours,
    overtimePay: payslip.overtimePay,
    latePenalty: payslip.latePenalty,
    halfDayDeduction: payslip.halfDayDeduction,
    unpaidLeaveDeduction: payslip.unpaidLeaveDeduction,
    otherDeductions: payslip.otherDeductions,
    bonuses: payslip.bonuses,
    netSalary: payslip.netSalary,
  });

  return new NextResponse(new Uint8Array(pdfBuffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="payslip-${payslip.employee.employeeCode}-${payslip.year}-${String(payslip.month).padStart(2, "0")}.pdf"`,
    },
  });
}
