import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { payrollGenerateSchema } from "@/lib/validations";
import { calculateMonthlySalaryServer } from "@/lib/calculations/salary";
import { createNotification, logActivity } from "@/lib/utils/audit";

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth({ permission: "payroll:manage" });
  if (!auth.ok) return auth.response;

  const body = await request.json();
  const parsed = payrollGenerateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid payroll period" },
      { status: 400 }
    );
  }

  const { month, year, workingDaysInMonth } = parsed.data;

  // Prevent duplicate payroll generation for the same month & year
  const existingPayroll = await prisma.payroll.findUnique({
    where: { month_year: { month, year } },
  });
  if (existingPayroll) {
    return NextResponse.json(
      {
        error: `Payroll for ${String(month).padStart(2, "0")}/${year} has already been generated.`,
      },
      { status: 409 }
    );
  }

  const monthPrefix = `${year}-${String(month).padStart(2, "0")}`;
  const monthStart = new Date(Date.UTC(year, month - 1, 1));
  const monthEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59));

  const [rule, employees, attendances, unpaidLeaves] = await Promise.all([
    prisma.attendanceRule.findFirst({ where: { isDefault: true } }),
    prisma.employee.findMany({
      where: { status: "ACTIVE" },
      include: { salaryProfile: true },
    }),
    prisma.attendance.findMany({
      where: { dateKey: { startsWith: monthPrefix } },
    }),
    prisma.leaveRequest.findMany({
      where: {
        leaveType: "UNPAID",
        status: "APPROVED",
        startDate: { lte: monthEnd },
        endDate: { gte: monthStart },
      },
    }),
  ]);

  const attByEmp = new Map<string, typeof attendances>();
  for (const a of attendances) {
    const list = attByEmp.get(a.employeeId) || [];
    list.push(a);
    attByEmp.set(a.employeeId, list);
  }

  const unpaidByEmp = new Map<string, number>();
  for (const l of unpaidLeaves) {
    unpaidByEmp.set(l.employeeId, (unpaidByEmp.get(l.employeeId) || 0) + l.daysCount);
  }

  const payroll = await prisma.$transaction(async (tx) => {
    let totalGross = 0;
    let totalDeductions = 0;
    let totalNet = 0;

    const createdPayroll = await tx.payroll.create({
      data: {
        month,
        year,
        status: "FINALIZED",
        generatedById: auth.session.userId,
        totalEmployees: employees.length,
      },
    });

    for (const emp of employees) {
      const empAtt = attByEmp.get(emp.id) || [];
      const presentDays = empAtt.filter((a) => a.status === "PRESENT").length;
      const lateDays = empAtt.filter((a) => a.status === "LATE").length;
      const halfDays = empAtt.filter((a) => a.status === "HALF_DAY").length;
      const absentDays = empAtt.filter((a) => a.status === "ABSENT").length;
      const approvedOvertimeHours = empAtt.reduce((s, a) => s + a.overtimeHours, 0);
      const unpaidLeaveDays = unpaidByEmp.get(emp.id) || 0;

      const sp = emp.salaryProfile;
      const monthlySalary = sp?.baseMonthlySalary ?? emp.monthlySalary;

      const breakdown = calculateMonthlySalaryServer({
        monthlySalary,
        workingDaysInMonth,
        presentDays,
        lateDays,
        halfDays,
        absentDays,
        unpaidLeaveDays,
        approvedOvertimeHours,
        minimumDailyHours: rule?.minimumWorkingHours ?? 8,
        latePenaltyRate: sp?.latePenaltyRate ?? rule?.latePenaltyRate ?? 0.1,
        halfDayPenaltyRate: sp?.halfDayPenaltyRate ?? rule?.halfDayPenaltyRate ?? 0.5,
        unpaidLeaveDeductionRate:
          sp?.unpaidLeaveRate ?? rule?.unpaidLeaveDeductionRate ?? 1.0,
        overtimeRateMultiplier:
          sp?.overtimeBonusRate ?? rule?.overtimeRateMultiplier ?? 1.5,
        allowances: sp?.allowances ?? 0,
      });

      totalGross += breakdown.grossEarnings;
      totalDeductions += breakdown.totalDeductions;
      totalNet += breakdown.netSalary;

      await tx.payslip.create({
        data: {
          payrollId: createdPayroll.id,
          employeeId: emp.id,
          month,
          year,
          baseSalary: breakdown.baseSalary,
          workingDays: workingDaysInMonth,
          presentDays,
          lateDays,
          halfDays,
          absentDays,
          unpaidLeaveDays,
          overtimeHours: approvedOvertimeHours,
          overtimePay: breakdown.overtimePay,
          latePenalty: breakdown.latePenalty,
          halfDayDeduction: breakdown.halfDayDeduction,
          unpaidLeaveDeduction: breakdown.unpaidLeaveDeduction,
          otherDeductions: breakdown.otherDeductions,
          bonuses: breakdown.allowances + breakdown.bonuses,
          netSalary: breakdown.netSalary,
        },
      });
    }

    return tx.payroll.update({
      where: { id: createdPayroll.id },
      data: {
        totalGross: Math.round(totalGross * 100) / 100,
        totalDeductions: Math.round(totalDeductions * 100) / 100,
        totalNet: Math.round(totalNet * 100) / 100,
      },
      include: { payslips: true },
    });
  });

  for (const emp of employees) {
    if (emp.userId) {
      await createNotification({
        userId: emp.userId,
        title: `Payslip Ready: ${String(month).padStart(2, "0")}/${year}`,
        message: "Your monthly payslip has been generated.",
        type: "success",
      });
    }
  }

  await logActivity({
    userId: auth.session.userId,
    action: "GENERATE_PAYROLL",
    entityType: "Payroll",
    entityId: payroll.id,
    details: { month, year, totalEmployees: employees.length },
  });

  return NextResponse.json({ payroll }, { status: 201 });
}
