import { NextResponse, type NextRequest } from "next/server";
import { requireApiAuth } from "@/lib/auth/server";
import { prisma } from "@/lib/db/prisma";
import {
  calculateAttendancePercentage,
  calculateMonthlySalaryServer,
} from "@/lib/calculations/salary";
import { z } from "zod";

const calcSchema = z.object({
  mode: z.enum(["salary", "attendance"]),
  monthlySalary: z.coerce.number().min(0).optional(),
  workingDaysInMonth: z.coerce.number().min(1).max(31).optional(),
  presentDays: z.coerce.number().min(0).optional(),
  lateDays: z.coerce.number().min(0).optional(),
  halfDays: z.coerce.number().min(0).optional(),
  absentDays: z.coerce.number().min(0).optional(),
  unpaidLeaveDays: z.coerce.number().min(0).optional(),
  approvedOvertimeHours: z.coerce.number().min(0).optional(),
  allowances: z.coerce.number().min(0).optional(),
  bonuses: z.coerce.number().min(0).optional(),
  otherDeductions: z.coerce.number().min(0).optional(),
  totalDays: z.coerce.number().min(1).optional(),
});

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const body = await request.json();
  const parsed = calcSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid input" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  if (d.mode === "attendance") {
    const result = calculateAttendancePercentage(
      d.totalDays ?? 30,
      d.presentDays ?? 0
    );
    return NextResponse.json({ result });
  }

  const rule = await prisma.attendanceRule.findFirst({ where: { isDefault: true } });
  const result = calculateMonthlySalaryServer({
    monthlySalary: d.monthlySalary ?? 0,
    workingDaysInMonth: d.workingDaysInMonth ?? 30,
    presentDays: d.presentDays ?? 0,
    lateDays: d.lateDays ?? 0,
    halfDays: d.halfDays ?? 0,
    absentDays: d.absentDays ?? 0,
    unpaidLeaveDays: d.unpaidLeaveDays ?? 0,
    approvedOvertimeHours: d.approvedOvertimeHours ?? 0,
    minimumDailyHours: rule?.minimumWorkingHours ?? 8,
    latePenaltyRate: rule?.latePenaltyRate ?? 0.1,
    halfDayPenaltyRate: rule?.halfDayPenaltyRate ?? 0.5,
    unpaidLeaveDeductionRate: rule?.unpaidLeaveDeductionRate ?? 1.0,
    overtimeRateMultiplier: rule?.overtimeRateMultiplier ?? 1.5,
    allowances: d.allowances ?? 0,
    bonuses: d.bonuses ?? 0,
    otherDeductions: d.otherDeductions ?? 0,
  });

  return NextResponse.json({ result, rule });
}
