import { google, type sheets_v4 } from "googleapis";
import { formatInTimeZone } from "date-fns-tz";
import { prisma } from "@/lib/db/prisma";
import { DEFAULT_TIMEZONE, getDateKeyInTz } from "@/lib/calculations/attendance";

export const GOOGLE_SHEETS_TABS = {
  EMPLOYEES: "Employees",
  ATTENDANCE: "Attendance",
  LEAVE_REQUESTS: "Leave Requests",
  HOLIDAYS: "Holidays",
  DEPARTMENTS: "Departments",
  MONTHLY_REPORT: "Monthly Attendance Report",
  ATTENDANCE_SUMMARY: "Attendance Summary",
  ACTIVITY_LOG: "Activity Log",
} as const;

const TAB_HEADERS: Record<string, string[]> = {
  [GOOGLE_SHEETS_TABS.EMPLOYEES]: [
    "Record ID",
    "Employee ID",
    "Full Name",
    "Email",
    "Phone",
    "Department",
    "Designation",
    "Employment Type",
    "Joining Date",
    "Status",
    "Updated At",
  ],
  [GOOGLE_SHEETS_TABS.ATTENDANCE]: [
    "Record ID",
    "Employee ID",
    "Employee Name",
    "Department",
    "Date",
    "Status",
    "Check-in",
    "Check-out",
    "Working Hours",
    "Late Minutes",
    "Half-Day Approved",
    "Finalized",
    "Remarks",
    "Updated At",
  ],
  [GOOGLE_SHEETS_TABS.LEAVE_REQUESTS]: [
    "Record ID",
    "Employee ID",
    "Employee Name",
    "Leave Type",
    "Start Date",
    "End Date",
    "Days",
    "Status",
    "Reason",
    "Reviewed By",
    "Review Note",
    "Updated At",
  ],
  [GOOGLE_SHEETS_TABS.HOLIDAYS]: [
    "Record ID",
    "Date",
    "Holiday Name",
    "Description",
    "Optional",
    "Created At",
  ],
  [GOOGLE_SHEETS_TABS.DEPARTMENTS]: [
    "Record ID",
    "Code",
    "Name",
    "Description",
    "Updated At",
  ],
  [GOOGLE_SHEETS_TABS.MONTHLY_REPORT]: [
    "Record ID",
    "Month",
    "Employee ID",
    "Employee Name",
    "Department",
    "Present Days",
    "Late Days",
    "Half Days",
    "Absent Days",
    "Leave Days",
    "Total Working Hours",
    "Overtime Hours",
    "Total Late Minutes",
    "Updated At",
  ],
  [GOOGLE_SHEETS_TABS.ATTENDANCE_SUMMARY]: [
    "Record ID",
    "Month",
    "Total Employees",
    "Total Records",
    "Present Count",
    "Late Count",
    "Half-Day Count",
    "Absent Count",
    "Leave Count",
    "Total Working Hours",
    "Total Overtime Hours",
    "Updated At",
  ],
  [GOOGLE_SHEETS_TABS.ACTIVITY_LOG]: [
    "Record ID",
    "Timestamp",
    "Actor",
    "Action",
    "Entity Type",
    "Entity ID",
    "Details",
  ],
};

export interface GoogleSheetsConfig {
  email: string;
  privateKey: string;
  spreadsheetId: string;
}

export function getGoogleSheetsConfig(): GoogleSheetsConfig | null {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() || "";
  const rawKey = process.env.GOOGLE_PRIVATE_KEY?.trim() || "";
  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim() || "";

  if (!email || !rawKey || !spreadsheetId) {
    return null;
  }

  return {
    email,
    privateKey: rawKey.replace(/\\n/g, "\n"),
    spreadsheetId,
  };
}

export function isGoogleSheetsConfigured(): boolean {
  return getGoogleSheetsConfig() !== null;
}

function formatTs(date: Date | null | undefined, tz = DEFAULT_TIMEZONE): string {
  if (!date) return "";
  return formatInTimeZone(date, tz, "yyyy-MM-dd HH:mm:ss");
}

function createSheetsClient(config: GoogleSheetsConfig): sheets_v4.Sheets {
  const auth = new google.auth.JWT({
    email: config.email,
    key: config.privateKey,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
  return google.sheets({ version: "v4", auth });
}

async function withRetry<T>(
  fn: () => Promise<T>,
  maxAttempts = 3
): Promise<{ result: T; attempts: number }> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const result = await fn();
      return { result, attempts: attempt };
    } catch (error) {
      lastError = error;
      if (attempt < maxAttempts) {
        const delayMs = 300 * Math.pow(3, attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw { error: lastError, attempts: maxAttempts };
}

async function ensureAllTabsAndHeaders(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string
): Promise<void> {
  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets.properties.title",
  });
  const existingTitles = new Set(
    (meta.data.sheets || [])
      .map((s) => s.properties?.title)
      .filter((t): t is string => Boolean(t))
  );

  const missingTitles = Object.values(GOOGLE_SHEETS_TABS).filter(
    (title) => !existingTitles.has(title)
  );

  if (missingTitles.length > 0) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: missingTitles.map((title) => ({
          addSheet: { properties: { title } },
        })),
      },
    });
  }

  // Ensure row 1 headers exist on every tab
  const headerUpdates: sheets_v4.Schema$ValueRange[] = [];
  for (const [tabName, headers] of Object.entries(TAB_HEADERS)) {
    const firstRow = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `'${tabName}'!1:1`,
    });
    const current = firstRow.data.values?.[0] || [];
    if (current.length === 0 || current[0] !== headers[0]) {
      headerUpdates.push({
        range: `'${tabName}'!A1`,
        values: [headers],
      });
    }
  }

  if (headerUpdates.length > 0) {
    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId,
      requestBody: {
        valueInputOption: "USER_ENTERED",
        data: headerUpdates,
      },
    });
  }
}

/**
 * Upserts rows into a sheet tab keyed by unique Column A ("Record ID")
 * so existing records are updated in place without creating duplicates.
 */
async function upsertSheetRows(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  tabName: string,
  rows: (string | number | boolean)[][]
): Promise<{ updated: number; appended: number }> {
  if (rows.length === 0) return { updated: 0, appended: 0 };

  const colA = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${tabName}'!A:A`,
  });

  const existingIdToRow = new Map<string, number>();
  const existingValues = colA.data.values || [];
  for (let idx = 1; idx < existingValues.length; idx += 1) {
    const id = String(existingValues[idx]?.[0] || "").trim();
    if (id) {
      existingIdToRow.set(id, idx + 1); // 1-based sheet row number
    }
  }

  const updates: sheets_v4.Schema$ValueRange[] = [];
  const appends: (string | number | boolean)[][] = [];

  for (const row of rows) {
    const recordId = String(row[0] || "").trim();
    if (!recordId) continue;
    const rowNum = existingIdToRow.get(recordId);
    if (rowNum) {
      updates.push({
        range: `'${tabName}'!A${rowNum}`,
        values: [row],
      });
    } else {
      appends.push(row);
    }
  }

  if (updates.length > 0) {
    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId,
      requestBody: {
        valueInputOption: "USER_ENTERED",
        data: updates,
      },
    });
  }

  if (appends.length > 0) {
    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: `'${tabName}'!A1`,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: {
        values: appends,
      },
    });
  }

  return { updated: updates.length, appended: appends.length };
}

export function formatAttendanceSheetRow(att: {
  id: string;
  dateKey: string;
  status: string;
  checkInTime: Date | null;
  checkOutTime: Date | null;
  workingHours: number;
  lateMinutes: number;
  halfDayApproved: boolean | null;
  isFinalized: boolean;
  notes: string | null;
  correctionReason: string | null;
  updatedAt: Date;
  employee: {
    employeeCode: string;
    fullName: string;
    department?: { name: string } | null;
  };
}): (string | number | boolean)[] {
  const remarksParts = [
    att.correctionReason ? `Correction: ${att.correctionReason}` : "",
    att.notes || "",
  ].filter(Boolean);

  return [
    att.id,
    att.employee.employeeCode,
    att.employee.fullName,
    att.employee.department?.name || "Unassigned",
    att.dateKey,
    att.status,
    formatTs(att.checkInTime),
    formatTs(att.checkOutTime),
    Number(att.workingHours || 0),
    Number(att.lateMinutes || 0),
    att.halfDayApproved === null ? "" : att.halfDayApproved ? "YES" : "PENDING",
    att.isFinalized ? "YES" : "NO",
    remarksParts.join(" | "),
    formatTs(att.updatedAt),
  ];
}

export async function buildMonthlySummaryData(monthKey: string) {
  const [employees, attendances] = await Promise.all([
    prisma.employee.findMany({
      include: { department: { select: { name: true } } },
      orderBy: { employeeCode: "asc" },
    }),
    prisma.attendance.findMany({
      where: { dateKey: { startsWith: monthKey } },
      include: {
        employee: {
          include: { department: { select: { name: true } } },
        },
      },
    }),
  ]);

  const byEmp = new Map<
    string,
    {
      present: number;
      late: number;
      halfDay: number;
      absent: number;
      leave: number;
      hours: number;
      overtime: number;
      lateMinutes: number;
    }
  >();

  let totalPresent = 0;
  let totalLate = 0;
  let totalHalfDay = 0;
  let totalAbsent = 0;
  let totalLeave = 0;
  let totalWorkingHours = 0;
  let totalOvertimeHours = 0;

  for (const r of attendances) {
    const cur = byEmp.get(r.employeeId) || {
      present: 0,
      late: 0,
      halfDay: 0,
      absent: 0,
      leave: 0,
      hours: 0,
      overtime: 0,
      lateMinutes: 0,
    };

    if (r.status === "PRESENT") {
      cur.present += 1;
      totalPresent += 1;
    } else if (r.status === "LATE") {
      cur.late += 1;
      totalLate += 1;
    } else if (r.status === "HALF_DAY") {
      cur.halfDay += 1;
      totalHalfDay += 1;
    } else if (r.status === "ABSENT") {
      cur.absent += 1;
      totalAbsent += 1;
    } else if (r.status === "LEAVE") {
      cur.leave += 1;
      totalLeave += 1;
    }

    cur.hours += Number(r.workingHours || 0);
    cur.overtime += Number(r.overtimeHours || 0);
    cur.lateMinutes += Number(r.lateMinutes || 0);
    totalWorkingHours += Number(r.workingHours || 0);
    totalOvertimeHours += Number(r.overtimeHours || 0);
    byEmp.set(r.employeeId, cur);
  }

  const nowTs = formatTs(new Date());
  const monthlyRows = employees.map((emp) => {
    const s = byEmp.get(emp.id) || {
      present: 0,
      late: 0,
      halfDay: 0,
      absent: 0,
      leave: 0,
      hours: 0,
      overtime: 0,
      lateMinutes: 0,
    };
    return [
      `${monthKey}::${emp.id}`,
      monthKey,
      emp.employeeCode,
      emp.fullName,
      emp.department?.name || "Unassigned",
      s.present,
      s.late,
      s.halfDay,
      s.absent,
      s.leave,
      Math.round(s.hours * 100) / 100,
      Math.round(s.overtime * 100) / 100,
      s.lateMinutes,
      nowTs,
    ];
  });

  const summaryRow = [
    monthKey,
    monthKey,
    employees.length,
    attendances.length,
    totalPresent,
    totalLate,
    totalHalfDay,
    totalAbsent,
    totalLeave,
    Math.round(totalWorkingHours * 100) / 100,
    Math.round(totalOvertimeHours * 100) / 100,
    nowTs,
  ];

  return { monthlyRows, summaryRow };
}

async function recordSyncLog(input: {
  entityType: string;
  entityId: string;
  sheetName: string;
  status: "SUCCESS" | "FAILED" | "SKIPPED";
  recordsSynced?: number;
  errorMessage?: string | null;
  triggeredByUserId?: string | null;
}) {
  try {
    await prisma.googleSheetsSyncLog.create({
      data: {
        syncType: `${input.entityType}:${input.entityId}`,
        status: input.status,
        recordsSynced: input.recordsSynced ?? (input.status === "SUCCESS" ? 1 : 0),
        errorMessage: input.errorMessage
          ? `[${input.sheetName}] ${input.errorMessage}`
          : null,
        triggeredByUserId: input.triggeredByUserId || null,
      },
    });
  } catch (err) {
    console.error("Failed to persist GoogleSheetsSyncLog:", err);
  }
}

export async function syncAttendanceRecordToSheets(attendanceId: string) {
  const config = getGoogleSheetsConfig();
  if (!config) {
    await recordSyncLog({
      entityType: "Attendance",
      entityId: attendanceId,
      sheetName: GOOGLE_SHEETS_TABS.ATTENDANCE,
      status: "SKIPPED",
      recordsSynced: 0,
      errorMessage:
        "Google Sheets credentials or spreadsheet ID not configured in environment.",
    });
    return { status: "SKIPPED" as const };
  }

  try {
    const attendance = await prisma.attendance.findUnique({
      where: { id: attendanceId },
      include: {
        employee: {
          include: { department: { select: { name: true } } },
        },
      },
    });
    if (!attendance) {
      return { status: "SKIPPED" as const };
    }

    const monthKey = attendance.dateKey.slice(0, 7);
    const { monthlyRows, summaryRow } = await buildMonthlySummaryData(monthKey);

    await withRetry(async () => {
      const sheets = createSheetsClient(config);
      await ensureAllTabsAndHeaders(sheets, config.spreadsheetId);
      await upsertSheetRows(sheets, config.spreadsheetId, GOOGLE_SHEETS_TABS.ATTENDANCE, [
        formatAttendanceSheetRow(attendance),
      ]);
      await upsertSheetRows(
        sheets,
        config.spreadsheetId,
        GOOGLE_SHEETS_TABS.MONTHLY_REPORT,
        monthlyRows
      );
      await upsertSheetRows(
        sheets,
        config.spreadsheetId,
        GOOGLE_SHEETS_TABS.ATTENDANCE_SUMMARY,
        [summaryRow]
      );
    });

    await recordSyncLog({
      entityType: "Attendance",
      entityId: attendanceId,
      sheetName: GOOGLE_SHEETS_TABS.ATTENDANCE,
      status: "SUCCESS",
      recordsSynced: 1 + monthlyRows.length + 1,
    });
    return { status: "SUCCESS" as const };
  } catch (err) {
    const wrapped = err as { error?: unknown; attempts?: number };
    const message =
      wrapped?.error instanceof Error
        ? wrapped.error.message
        : err instanceof Error
          ? err.message
          : "Google Sheets sync failed";
    await recordSyncLog({
      entityType: "Attendance",
      entityId: attendanceId,
      sheetName: GOOGLE_SHEETS_TABS.ATTENDANCE,
      status: "FAILED",
      recordsSynced: 0,
      errorMessage: `${message} (attempts: ${wrapped?.attempts || 3})`,
    });
    return { status: "FAILED" as const, error: message };
  }
}

export async function syncLeaveRequestToSheets(leaveId: string) {
  const config = getGoogleSheetsConfig();
  if (!config) {
    await recordSyncLog({
      entityType: "LeaveRequest",
      entityId: leaveId,
      sheetName: GOOGLE_SHEETS_TABS.LEAVE_REQUESTS,
      status: "SKIPPED",
      recordsSynced: 0,
      errorMessage: "Google Sheets credentials not configured.",
    });
    return { status: "SKIPPED" as const };
  }

  try {
    const leave = await prisma.leaveRequest.findUnique({
      where: { id: leaveId },
      include: {
        employee: { select: { employeeCode: true, fullName: true } },
        reviewedBy: { select: { fullName: true } },
      },
    });
    if (!leave) return { status: "SKIPPED" as const };

    const row = [
      leave.id,
      leave.employee.employeeCode,
      leave.employee.fullName,
      leave.leaveType,
      getDateKeyInTz(leave.startDate),
      getDateKeyInTz(leave.endDate),
      leave.daysCount,
      leave.status,
      leave.reason,
      leave.reviewedBy?.fullName || "",
      leave.reviewNote || "",
      formatTs(leave.updatedAt),
    ];

    await withRetry(async () => {
      const sheets = createSheetsClient(config);
      await ensureAllTabsAndHeaders(sheets, config.spreadsheetId);
      await upsertSheetRows(
        sheets,
        config.spreadsheetId,
        GOOGLE_SHEETS_TABS.LEAVE_REQUESTS,
        [row]
      );
    });

    await recordSyncLog({
      entityType: "LeaveRequest",
      entityId: leaveId,
      sheetName: GOOGLE_SHEETS_TABS.LEAVE_REQUESTS,
      status: "SUCCESS",
      recordsSynced: 1,
    });
    return { status: "SUCCESS" as const };
  } catch (err) {
    const wrapped = err as { error?: unknown; attempts?: number };
    const message =
      wrapped?.error instanceof Error
        ? wrapped.error.message
        : err instanceof Error
          ? err.message
          : "Google Sheets leave sync failed";
    await recordSyncLog({
      entityType: "LeaveRequest",
      entityId: leaveId,
      sheetName: GOOGLE_SHEETS_TABS.LEAVE_REQUESTS,
      status: "FAILED",
      recordsSynced: 0,
      errorMessage: `${message} (attempts: ${wrapped?.attempts || 3})`,
    });
    return { status: "FAILED" as const, error: message };
  }
}

export async function syncEmployeeToSheets(employeeId: string) {
  const config = getGoogleSheetsConfig();
  if (!config) {
    await recordSyncLog({
      entityType: "Employee",
      entityId: employeeId,
      sheetName: GOOGLE_SHEETS_TABS.EMPLOYEES,
      status: "SKIPPED",
      recordsSynced: 0,
      errorMessage:
        "Google Sheets credentials or spreadsheet ID not configured in environment.",
    });
    return { status: "SKIPPED" as const };
  }

  try {
    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
      include: { department: { select: { name: true } } },
    });
    if (!employee) return { status: "SKIPPED" as const };

    const row = [
      employee.id,
      employee.employeeCode,
      employee.fullName,
      employee.email,
      employee.phone || "",
      employee.department?.name || "",
      employee.designation,
      employee.employmentType,
      getDateKeyInTz(employee.joiningDate),
      employee.status,
      formatTs(employee.updatedAt),
    ];

    await withRetry(async () => {
      const sheets = createSheetsClient(config);
      await ensureAllTabsAndHeaders(sheets, config.spreadsheetId);
      await upsertSheetRows(
        sheets,
        config.spreadsheetId,
        GOOGLE_SHEETS_TABS.EMPLOYEES,
        [row]
      );
    });

    await recordSyncLog({
      entityType: "Employee",
      entityId: employeeId,
      sheetName: GOOGLE_SHEETS_TABS.EMPLOYEES,
      status: "SUCCESS",
      recordsSynced: 1,
    });
    return { status: "SUCCESS" as const };
  } catch (err) {
    const wrapped = err as { error?: unknown; attempts?: number };
    const message =
      wrapped?.error instanceof Error
        ? wrapped.error.message
        : err instanceof Error
          ? err.message
          : "Google Sheets employee sync failed";
    await recordSyncLog({
      entityType: "Employee",
      entityId: employeeId,
      sheetName: GOOGLE_SHEETS_TABS.EMPLOYEES,
      status: "FAILED",
      recordsSynced: 0,
      errorMessage: `${message} (attempts: ${wrapped?.attempts || 3})`,
    });
    return { status: "FAILED" as const, error: message };
  }
}

export async function syncAllToGoogleSheets(
  month?: string,
  triggeredByUserId?: string
) {
  const monthKey = month || getDateKeyInTz(new Date()).slice(0, 7);
  const config = getGoogleSheetsConfig();
  if (!config) {
    await recordSyncLog({
      entityType: "FullSync",
      entityId: monthKey,
      sheetName: "ALL",
      status: "SKIPPED",
      recordsSynced: 0,
      triggeredByUserId,
      errorMessage:
        "Missing GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY, or GOOGLE_SHEETS_SPREADSHEET_ID in .env.local.",
    });
    return {
      status: "SKIPPED" as const,
      error:
        "Google Sheets credentials or Spreadsheet ID are not configured yet in .env.local.",
    };
  }

  try {
    const [
      departments,
      employees,
      attendances,
      leaves,
      holidays,
      activityLogs,
      summaryData,
    ] = await Promise.all([
      prisma.department.findMany({ orderBy: { code: "asc" } }),
      prisma.employee.findMany({
        include: { department: { select: { name: true } } },
        orderBy: { employeeCode: "asc" },
      }),
      prisma.attendance.findMany({
        where: { dateKey: { startsWith: monthKey } },
        include: {
          employee: { include: { department: { select: { name: true } } } },
        },
        orderBy: [{ dateKey: "desc" }, { createdAt: "desc" }],
      }),
      prisma.leaveRequest.findMany({
        include: {
          employee: { select: { employeeCode: true, fullName: true } },
          reviewedBy: { select: { fullName: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 300,
      }),
      prisma.holiday.findMany({ orderBy: { dateKey: "asc" } }),
      prisma.activityLog.findMany({
        include: { user: { select: { fullName: true, username: true } } },
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
      buildMonthlySummaryData(monthKey),
    ]);

    const deptRows = departments.map((d) => [
      d.id,
      d.code,
      d.name,
      d.description || "",
      formatTs(d.updatedAt),
    ]);

    const empRows = employees.map((e) => [
      e.id,
      e.employeeCode,
      e.fullName,
      e.email,
      e.phone || "",
      e.department?.name || "",
      e.designation,
      e.employmentType,
      getDateKeyInTz(e.joiningDate),
      e.status,
      formatTs(e.updatedAt),
    ]);

    const attRows = attendances.map(formatAttendanceSheetRow);

    const leaveRows = leaves.map((l) => [
      l.id,
      l.employee.employeeCode,
      l.employee.fullName,
      l.leaveType,
      getDateKeyInTz(l.startDate),
      getDateKeyInTz(l.endDate),
      l.daysCount,
      l.status,
      l.reason,
      l.reviewedBy?.fullName || "",
      l.reviewNote || "",
      formatTs(l.updatedAt),
    ]);

    const holidayRows = holidays.map((h) => [
      h.id,
      h.dateKey,
      h.name,
      h.description || "",
      h.isOptional ? "YES" : "NO",
      formatTs(h.createdAt),
    ]);

    const logRows = activityLogs.map((a) => [
      a.id,
      formatTs(a.createdAt),
      a.user?.fullName || a.user?.username || "System",
      a.action,
      a.entityType,
      a.entityId || "",
      a.details ? JSON.stringify(a.details) : "",
    ]);

    const counts: Record<string, { updated: number; appended: number }> = {};

    await withRetry(async () => {
      const sheets = createSheetsClient(config);
      await ensureAllTabsAndHeaders(sheets, config.spreadsheetId);

      counts.departments = await upsertSheetRows(
        sheets,
        config.spreadsheetId,
        GOOGLE_SHEETS_TABS.DEPARTMENTS,
        deptRows
      );
      counts.employees = await upsertSheetRows(
        sheets,
        config.spreadsheetId,
        GOOGLE_SHEETS_TABS.EMPLOYEES,
        empRows
      );
      counts.attendance = await upsertSheetRows(
        sheets,
        config.spreadsheetId,
        GOOGLE_SHEETS_TABS.ATTENDANCE,
        attRows
      );
      counts.leaves = await upsertSheetRows(
        sheets,
        config.spreadsheetId,
        GOOGLE_SHEETS_TABS.LEAVE_REQUESTS,
        leaveRows
      );
      counts.holidays = await upsertSheetRows(
        sheets,
        config.spreadsheetId,
        GOOGLE_SHEETS_TABS.HOLIDAYS,
        holidayRows
      );
      counts.monthlyReport = await upsertSheetRows(
        sheets,
        config.spreadsheetId,
        GOOGLE_SHEETS_TABS.MONTHLY_REPORT,
        summaryData.monthlyRows
      );
      counts.summary = await upsertSheetRows(
        sheets,
        config.spreadsheetId,
        GOOGLE_SHEETS_TABS.ATTENDANCE_SUMMARY,
        [summaryData.summaryRow]
      );
      counts.activityLog = await upsertSheetRows(
        sheets,
        config.spreadsheetId,
        GOOGLE_SHEETS_TABS.ACTIVITY_LOG,
        logRows
      );
    });

    const totalRecords = Object.values(counts).reduce(
      (sum, c) => sum + c.appended + c.updated,
      0
    );

    await recordSyncLog({
      entityType: "FullSync",
      entityId: monthKey,
      sheetName: "ALL",
      status: "SUCCESS",
      recordsSynced: totalRecords,
      triggeredByUserId,
    });

    return { status: "SUCCESS" as const, monthKey, counts };
  } catch (err) {
    const wrapped = err as { error?: unknown; attempts?: number };
    const message =
      wrapped?.error instanceof Error
        ? wrapped.error.message
        : err instanceof Error
          ? err.message
          : "Full Google Sheets synchronization failed";

    await recordSyncLog({
      entityType: "FullSync",
      entityId: monthKey,
      sheetName: "ALL",
      status: "FAILED",
      recordsSynced: 0,
      triggeredByUserId,
      errorMessage: `${message} (attempts: ${wrapped?.attempts || 3})`,
    });

    return { status: "FAILED" as const, error: message };
  }
}

export async function retryFailedGoogleSheetsSyncs(
  triggeredByUserId?: string
) {
  const failedLogs = await prisma.googleSheetsSyncLog.findMany({
    where: { status: "FAILED" },
    orderBy: { createdAt: "desc" },
    take: 25,
  });

  if (failedLogs.length === 0) {
    return { retried: 0, succeeded: 0, failed: 0 };
  }

  let succeeded = 0;
  let failed = 0;

  const seen = new Set<string>();
  for (const log of failedLogs) {
    const key = log.syncType;
    if (seen.has(key)) continue;
    seen.add(key);

    const [entityType, ...rest] = log.syncType.split(":");
    const entityId = rest.join(":");

    let outcome: { status: string } = { status: "SKIPPED" };
    if (entityType === "Attendance" && entityId) {
      outcome = await syncAttendanceRecordToSheets(entityId);
    } else if (entityType === "Employee" && entityId) {
      outcome = await syncEmployeeToSheets(entityId);
    } else if (entityType === "LeaveRequest" && entityId) {
      outcome = await syncLeaveRequestToSheets(entityId);
    } else if (entityType === "FullSync") {
      outcome = await syncAllToGoogleSheets(entityId || undefined, triggeredByUserId);
    }

    if (outcome.status === "SUCCESS") {
      succeeded += 1;
      await prisma.googleSheetsSyncLog.update({
        where: { id: log.id },
        data: { status: "SUCCESS", errorMessage: "Retried & resolved" },
      });
    } else if (outcome.status === "FAILED") {
      failed += 1;
    }
  }

  return { retried: seen.size, succeeded, failed };
}

/**
 * Fires Google Sheets sync asynchronously so check-in/check-out HTTP responses
 * are never blocked or failed if Google Sheets API is unavailable.
 */
export function triggerNonBlockingSheetsSync(
  label: string,
  fn: () => Promise<unknown>
): void {
  void Promise.resolve()
    .then(() => fn())
    .catch((err) => {
      console.error(`[GoogleSheets NonBlocking Sync - ${label}]`, err);
    });
}
