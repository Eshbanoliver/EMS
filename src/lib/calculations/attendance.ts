import { formatInTimeZone } from "date-fns-tz";
import type { AttendanceStatus } from "@prisma/client";

export const DEFAULT_TIMEZONE = process.env.DEFAULT_TIMEZONE || "Asia/Kolkata";

export interface AttendanceRuleInput {
  timezone: string;
  officeStartTime: string;
  officeEndTime: string;
  lateGraceMinutes?: number;
  lateArrivalLimit: string;
  halfDayLimit: string;
  halfDayHoursThreshold?: number;
  minimumWorkingHours: number;
  overtimeStartTime: string;
  weeklyOffDays: string[];
}

export const DEFAULT_ATTENDANCE_RULE: AttendanceRuleInput = {
  timezone: DEFAULT_TIMEZONE,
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

export function getDateKeyInTz(
  date: Date = new Date(),
  tz: string = DEFAULT_TIMEZONE
): string {
  return formatInTimeZone(date, tz, "yyyy-MM-dd");
}

export function getTimeHHmmInTz(
  date: Date = new Date(),
  tz: string = DEFAULT_TIMEZONE
): string {
  return formatInTimeZone(date, tz, "HH:mm");
}

export function getDayNameInTz(
  date: Date = new Date(),
  tz: string = DEFAULT_TIMEZONE
): string {
  return formatInTimeZone(date, tz, "EEEE").toUpperCase();
}

export function timeToMinutes(hhmm: string): number {
  const [hoursStr, minutesStr] = hhmm.split(":");
  const hours = Number(hoursStr);
  const minutes = Number(minutesStr);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return 0;
  return hours * 60 + minutes;
}

export function computeLateCutoffMinutes(rule: AttendanceRuleInput): number {
  const startMin = timeToMinutes(rule.officeStartTime || "09:30");
  if (typeof rule.lateGraceMinutes === "number" && rule.lateGraceMinutes >= 0) {
    return startMin + rule.lateGraceMinutes;
  }
  return timeToMinutes(rule.lateArrivalLimit || "09:40");
}

export function determineCheckInResult(
  checkInTime: Date,
  rule: AttendanceRuleInput,
  isHoliday: boolean = false
): { status: AttendanceStatus; lateMinutes: number } {
  if (isHoliday) {
    return { status: "HOLIDAY", lateMinutes: 0 };
  }

  const tz = rule.timezone || DEFAULT_TIMEZONE;
  const currentHHmm = getTimeHHmmInTz(checkInTime, tz);
  const currentMin = timeToMinutes(currentHHmm);
  const officeStartMin = timeToMinutes(rule.officeStartTime || "09:30");
  const lateCutoffMin = computeLateCutoffMinutes(rule);

  if (currentMin > lateCutoffMin) {
    return {
      status: "LATE",
      lateMinutes: Math.max(1, currentMin - officeStartMin),
    };
  }

  return { status: "PRESENT", lateMinutes: 0 };
}

export function determineCheckInStatus(
  checkInTime: Date,
  rule: AttendanceRuleInput,
  isHoliday: boolean = false
): AttendanceStatus {
  return determineCheckInResult(checkInTime, rule, isHoliday).status;
}

export function calculateCheckoutMetrics(
  checkInTime: Date,
  checkOutTime: Date,
  breakMinutes: number,
  rule: AttendanceRuleInput,
  checkInStatus: AttendanceStatus = "PRESENT"
): {
  workingHours: number;
  overtimeHours: number;
  finalStatus: AttendanceStatus;
  requiresHalfDayApproval: boolean;
} {
  const elapsedMs = Math.max(0, checkOutTime.getTime() - checkInTime.getTime());
  const netMinutes = Math.max(0, elapsedMs / 60000 - Math.max(0, breakMinutes));
  const workingHours = Math.round((netMinutes / 60) * 100) / 100;

  const minHours = rule.minimumWorkingHours > 0 ? rule.minimumWorkingHours : 8;
  const overtimeHours =
    workingHours > minHours
      ? Math.round((workingHours - minHours) * 100) / 100
      : 0;

  const halfDayThreshold =
    typeof rule.halfDayHoursThreshold === "number" && rule.halfDayHoursThreshold > 0
      ? rule.halfDayHoursThreshold
      : 4;

  let finalStatus: AttendanceStatus = checkInStatus;
  let requiresHalfDayApproval = false;

  if (
    checkInStatus !== "HOLIDAY" &&
    checkInStatus !== "LEAVE" &&
    workingHours < halfDayThreshold
  ) {
    finalStatus = "HALF_DAY";
    requiresHalfDayApproval = true;
  }

  return {
    workingHours,
    overtimeHours,
    finalStatus,
    requiresHalfDayApproval,
  };
}
