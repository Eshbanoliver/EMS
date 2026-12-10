import { describe, it, expect } from "vitest";
import {
  canAccessPath,
  hasPermission,
  sanitizeEmployeeForRole,
} from "@/lib/permissions/rbac";
import {
  calculateCheckoutMetrics,
  determineCheckInResult,
  determineCheckInStatus,
} from "@/lib/calculations/attendance";
import { formatAttendanceSheetRow } from "@/lib/google-sheets/sync";
import { computeNextEmployeeCodeFromList } from "@/lib/employees/code";
import {
  calculateAttendancePercentage,
  calculateMonthlySalaryServer,
} from "@/lib/calculations/salary";
import {
  calculateRemainingTime,
  calculateTaskDuration,
  computeEffectiveTaskStatus,
  getTaskTimingStatus,
} from "@/lib/calculations/timesheet";
import { validateUploadFile } from "@/lib/storage/adapter";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { signSessionToken, verifySessionToken } from "@/lib/auth/session";

describe("RBAC & Security", () => {
  it("enforces strict route access across all 5 roles", () => {
    expect(canAccessPath("ADMIN", "/admin/settings")).toBe(true);
    expect(canAccessPath("MANAGER", "/admin/settings")).toBe(false);
    expect(canAccessPath("MANAGER", "/manager/scheduling")).toBe(true);
    expect(canAccessPath("EMPLOYEE", "/manager/tasks")).toBe(false);
    expect(canAccessPath("EMPLOYEE", "/employee/timesheet")).toBe(true);
    expect(canAccessPath("TELEMARKETING", "/telemarketing/call-status")).toBe(true);
    expect(canAccessPath("CUSTOMER", "/telemarketing/leads")).toBe(false);
    expect(canAccessPath("CUSTOMER", "/customer/billing")).toBe(true);
  });

  it("restricts bank details and unrelated salaries to authorized roles", () => {
    const sample = {
      id: "emp-2",
      bankName: "HDFC",
      bankAccountHolder: "John Doe",
      bankAccountNumber: "1234567890",
      bankRoutingCode: "HDFC0001",
      monthlySalary: 75000,
    };

    const forAdmin = sanitizeEmployeeForRole(sample, "ADMIN", "emp-1");
    expect(forAdmin.bankAccountNumber).toBe("1234567890");
    expect(forAdmin.monthlySalary).toBe(75000);

    const forManager = sanitizeEmployeeForRole(sample, "MANAGER", "emp-1");
    expect(forManager.bankAccountNumber).toBeNull();
    expect(forManager.monthlySalary).toBe(0);

    const forSelf = sanitizeEmployeeForRole(sample, "EMPLOYEE", "emp-2");
    expect(forSelf.bankAccountNumber).toBeNull();
    expect(forSelf.monthlySalary).toBe(75000);
  });

  it("grants payroll management only to admin roles", () => {
    expect(hasPermission("ADMIN", "payroll:manage")).toBe(true);
    expect(hasPermission("MANAGER", "payroll:manage")).toBe(false);
    expect(hasPermission("EMPLOYEE", "payroll:manage")).toBe(false);
  });
});

describe("Attendance Rules (Asia/Kolkata)", () => {
  const rule = {
    timezone: "Asia/Kolkata",
    officeStartTime: "09:30",
    officeEndTime: "18:00",
    lateGraceMinutes: 10,
    lateArrivalLimit: "09:40",
    halfDayLimit: "13:30",
    halfDayHoursThreshold: 4,
    minimumWorkingHours: 8,
    overtimeStartTime: "18:00",
    weeklyOffDays: ["SUNDAY"],
  };

  it("determines PRESENT within 10m grace (<= 09:40) and LATE (> 09:40) with lateMinutes", () => {
    // 09:38 IST = 04:08 UTC -> within 10-min grace
    const onTime = determineCheckInResult(new Date("2026-12-10T04:08:00Z"), rule);
    expect(onTime.status).toBe("PRESENT");
    expect(onTime.lateMinutes).toBe(0);

    // 09:40 IST = 04:10 UTC -> exact grace cutoff
    expect(determineCheckInStatus(new Date("2026-12-10T04:10:00Z"), rule)).toBe("PRESENT");

    // 09:45 IST = 04:15 UTC -> 15 min after 09:30 start
    const late = determineCheckInResult(new Date("2026-12-10T04:15:00Z"), rule);
    expect(late.status).toBe("LATE");
    expect(late.lateMinutes).toBe(15);
  });

  it("marks working hours below 4h threshold as HALF_DAY requiring approval", () => {
    const checkIn = new Date("2026-12-10T04:00:00Z"); // 09:30 IST
    const earlyOut = new Date("2026-12-10T07:30:00Z"); // 13:00 IST (3.5h)
    const half = calculateCheckoutMetrics(checkIn, earlyOut, 0, rule, "PRESENT");
    expect(half.workingHours).toBe(3.5);
    expect(half.finalStatus).toBe("HALF_DAY");
    expect(half.requiresHalfDayApproval).toBe(true);
  });

  it("calculates net working hours and overtime after break deduction", () => {
    const checkIn = new Date("2026-12-10T04:00:00Z"); // 09:30 IST
    const checkOut = new Date("2026-12-10T14:30:00Z"); // 20:00 IST (10.5h elapsed)
    const res = calculateCheckoutMetrics(checkIn, checkOut, 30, rule, "PRESENT"); // 10.0h net
    expect(res.workingHours).toBe(10);
    expect(res.overtimeHours).toBe(2);
    expect(res.finalStatus).toBe("PRESENT");
  });

  it("formats Attendance rows deterministically for Google Sheets upsert", () => {
    const row = formatAttendanceSheetRow({
      id: "att-123",
      dateKey: "2026-12-10",
      status: "LATE",
      checkInTime: new Date("2026-12-10T04:15:00Z"),
      checkOutTime: new Date("2026-12-10T12:45:00Z"),
      workingHours: 8,
      lateMinutes: 15,
      halfDayApproved: null,
      isFinalized: true,
      notes: "Traffic",
      correctionReason: null,
      updatedAt: new Date("2026-12-10T12:45:00Z"),
      employee: {
        employeeCode: "EMP-0002",
        fullName: "John Doe",
        department: { name: "IT" },
      },
    });
    expect(row[0]).toBe("att-123");
    expect(row[1]).toBe("EMP-0002");
    expect(row[4]).toBe("2026-12-10");
    expect(row[5]).toBe("LATE");
    expect(row[6]).toBe("2026-12-10 09:45:00");
    expect(row[9]).toBe(15);
    expect(row[11]).toBe("YES");
  });
});

describe("Salary & Attendance Calculators", () => {
  it("computes net salary with overtime, late penalty, half-day, and unpaid leave deductions", () => {
    const breakdown = calculateMonthlySalaryServer({
      monthlySalary: 60000,
      workingDaysInMonth: 30,
      presentDays: 24,
      lateDays: 2,
      halfDays: 1,
      absentDays: 0,
      unpaidLeaveDays: 1,
      approvedOvertimeHours: 8,
      minimumDailyHours: 8,
      latePenaltyRate: 0.1,
      halfDayPenaltyRate: 0.5,
      unpaidLeaveDeductionRate: 1.0,
      overtimeRateMultiplier: 1.5,
    });
    // perDay = 2000, hourly = 250
    // overtimePay = 8 * 250 * 1.5 = 3000
    // latePenalty = 2 * 2000 * 0.1 = 400
    // halfDay = 1 * 2000 * 0.5 = 1000
    // unpaid = 1 * 2000 * 1.0 = 2000
    // net = 60000 + 3000 - 400 - 1000 - 2000 = 59600
    expect(breakdown.overtimePay).toBe(3000);
    expect(breakdown.latePenalty).toBe(400);
    expect(breakdown.halfDayDeduction).toBe(1000);
    expect(breakdown.unpaidLeaveDeduction).toBe(2000);
    expect(breakdown.netSalary).toBe(59600);
  });

  it("evaluates attendance threshold at 75%", () => {
    expect(calculateAttendancePercentage(30, 24).status).toBe("GOOD");
    expect(calculateAttendancePercentage(30, 15).status).toBe("BELOW_REQUIRED");
  });
});

describe("Timesheet & Task Deadlines", () => {
  it("computes duration, upcoming warning, and overdue transitions", () => {
    const now = new Date("2026-12-10T10:00:00Z");
    const accepted = new Date("2026-12-09T10:00:00Z");
    const in12h = new Date("2026-12-10T22:00:00Z");
    const past = new Date("2026-12-10T08:00:00Z");

    expect(calculateTaskDuration(accepted, in12h)).toBe("1d 12h");
    expect(getTaskTimingStatus(in12h, "IN_PROGRESS", now)).toBe("upcoming");
    expect(calculateRemainingTime(past, "IN_PROGRESS", now).isOverdue).toBe(true);
    expect(computeEffectiveTaskStatus("IN_PROGRESS", past, now)).toBe("OVERDUE");
    expect(computeEffectiveTaskStatus("COMPLETED", past, now)).toBe("COMPLETED");
  });
});

describe("Document Validation & Auth Crypto", () => {
  it("enforces file size and extension rules", () => {
    expect(validateUploadFile("contract.pdf", "application/pdf", 1024).valid).toBe(true);
    expect(validateUploadFile("malware.exe", "application/x-msdownload", 1024).valid).toBe(false);
    expect(validateUploadFile("huge.pdf", "application/pdf", 15 * 1024 * 1024, 10).valid).toBe(false);
  });

  it("hashes passwords and signs/verifies JWT sessions", async () => {
    const hash = await hashPassword("Demo@1234");
    expect(await verifyPassword("Demo@1234", hash)).toBe(true);
    expect(await verifyPassword("wrong", hash)).toBe(false);

    const token = await signSessionToken({
      userId: "u1",
      username: "admin",
      email: "admin@ems.com",
      fullName: "Admin User",
      roleCode: "ADMIN",
      employeeId: null,
      clientId: null,
    });
    const decoded = await verifySessionToken(token);
    expect(decoded?.userId).toBe("u1");
    expect(decoded?.roleCode).toBe("ADMIN");
  });

  it("generates sequential unique Employee IDs in EMP0001 format", () => {
    expect(computeNextEmployeeCodeFromList([])).toBe("EMP0001");
    expect(computeNextEmployeeCodeFromList(["EMP0001", "EMP0002"])).toBe("EMP0003");
    expect(computeNextEmployeeCodeFromList(["EMP-0001", "EMP-0005", "EMP0006"])).toBe("EMP0007");
  });
});
