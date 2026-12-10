import { formatInTimeZone } from "date-fns-tz";
import type { AttendanceStatus } from "@prisma/client";

export const DEFAULT_TIMEZONE = process.env.DEFAULT_TIMEZONE || "Asia/Kolkata";

export interface AttendanceRuleInput {
  timezone: string;
  officeStartTime: string;
  officeEndTime: string;
  lateArrivalLimit: string;
  halfDayLimit: string;
  minimumWorkingHours: number;
  overtimeStartTime: string;
  weeklyOffDays: string[];
}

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

export function determineCheckInStatus(
  checkInTime: Date,
  rule: AttendanceRuleInput,
  isHoliday: boolean = false
): AttendanceStatus {
  if (isHoliday) {
    return "HOLIDAY";
  }

  const tz = rule.timezone || DEFAULT_TIMEZONE;
  const currentHHmm = getTimeHHmmInTz(checkInTime, tz);
  const currentMin = timeToMinutes(currentHHmm);
  const lateMin = timeToMinutes(rule.lateArrivalLimit);
  const halfDayMin = timeToMinutes(rule.halfDayLimit);

  if (currentMin > halfDayMin) {
    return "HALF_DAY";
  }
  if (currentMin > lateMin) {
    return "LATE";
  }
  return "PRESENT";
}

export function calculateCheckoutMetrics(
  checkInTime: Date,
  checkOutTime: Date,
  breakMinutes: number,
  rule: AttendanceRuleInput
): { workingHours: number; overtimeHours: number } {
  const elapsedMs = Math.max(0, checkOutTime.getTime() - checkInTime.getTime());
  const netMinutes = Math.max(0, elapsedMs / 60000 - Math.max(0, breakMinutes));
  const workingHours = Math.round((netMinutes / 60) * 100) / 100;

  const minHours = rule.minimumWorkingHours > 0 ? rule.minimumWorkingHours : 8;
  const overtimeHours =
    workingHours > minHours
      ? Math.round((workingHours - minHours) * 100) / 100
      : 0;

  return { workingHours, overtimeHours };
}
