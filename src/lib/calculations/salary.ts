export interface SalaryCalculationInput {
  monthlySalary: number;
  workingDaysInMonth: number;
  presentDays: number;
  lateDays: number;
  halfDays: number;
  absentDays: number;
  unpaidLeaveDays: number;
  approvedOvertimeHours: number;
  minimumDailyHours: number;
  latePenaltyRate: number;
  halfDayPenaltyRate: number;
  unpaidLeaveDeductionRate: number;
  overtimeRateMultiplier: number;
  allowances?: number;
  bonuses?: number;
  otherDeductions?: number;
}

export interface SalaryCalculationBreakdown {
  baseSalary: number;
  perDaySalary: number;
  hourlyRate: number;
  allowances: number;
  bonuses: number;
  overtimePay: number;
  latePenalty: number;
  halfDayDeduction: number;
  unpaidLeaveDeduction: number;
  otherDeductions: number;
  grossEarnings: number;
  totalDeductions: number;
  netSalary: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function calculateMonthlySalaryServer(
  input: SalaryCalculationInput
): SalaryCalculationBreakdown {
  const days = Math.max(1, input.workingDaysInMonth || 30);
  const minHours = Math.max(1, input.minimumDailyHours || 8);
  const perDaySalary = input.monthlySalary / days;
  const hourlyRate = perDaySalary / minHours;

  const allowances = Math.max(0, input.allowances ?? 0);
  const bonuses = Math.max(0, input.bonuses ?? 0);
  const otherDeductions = Math.max(0, input.otherDeductions ?? 0);

  const overtimePay = round2(
    Math.max(0, input.approvedOvertimeHours) *
      hourlyRate *
      Math.max(0, input.overtimeRateMultiplier)
  );

  const latePenalty = round2(
    Math.max(0, input.lateDays) * perDaySalary * Math.max(0, input.latePenaltyRate)
  );

  const halfDayDeduction = round2(
    Math.max(0, input.halfDays) *
      perDaySalary *
      Math.max(0, input.halfDayPenaltyRate)
  );

  const unpaidDays =
    Math.max(0, input.absentDays) + Math.max(0, input.unpaidLeaveDays);
  const unpaidLeaveDeduction = round2(
    unpaidDays * perDaySalary * Math.max(0, input.unpaidLeaveDeductionRate)
  );

  const grossEarnings = round2(
    input.monthlySalary + allowances + bonuses + overtimePay
  );
  const totalDeductions = round2(
    latePenalty + halfDayDeduction + unpaidLeaveDeduction + otherDeductions
  );
  const netSalary = Math.max(0, round2(grossEarnings - totalDeductions));

  return {
    baseSalary: round2(input.monthlySalary),
    perDaySalary: round2(perDaySalary),
    hourlyRate: round2(hourlyRate),
    allowances: round2(allowances),
    bonuses: round2(bonuses),
    overtimePay,
    latePenalty,
    halfDayDeduction,
    unpaidLeaveDeduction,
    otherDeductions: round2(otherDeductions),
    grossEarnings,
    totalDeductions,
    netSalary,
  };
}

export function calculateAttendancePercentage(
  totalDays: number,
  presentDays: number
): {
  totalDays: number;
  presentDays: number;
  absentDays: number;
  percentage: number;
  status: "GOOD" | "BELOW_REQUIRED";
} {
  const safeTotal = Math.max(0, totalDays);
  const safePresent = Math.min(safeTotal, Math.max(0, presentDays));
  const absentDays = safeTotal - safePresent;
  const percentage =
    safeTotal > 0 ? round2((safePresent / safeTotal) * 100) : 0;

  return {
    totalDays: safeTotal,
    presentDays: safePresent,
    absentDays,
    percentage,
    status: percentage >= 75 ? "GOOD" : "BELOW_REQUIRED",
  };
}
