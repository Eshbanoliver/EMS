import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { getDateKeyInTz } from "@/lib/calculations/attendance";
import type { Prisma } from "@prisma/client";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const sp = request.nextUrl.searchParams;
  const employeeId = sp.get("employeeId") || "";
  const dateKey = sp.get("dateKey") || "";
  const month = sp.get("month"); // YYYY-MM

  const rule = await prisma.attendanceRule.findFirst({
    where: { isDefault: true },
  });
  const tz = rule?.timezone || "Asia/Kolkata";
  const todayKey = getDateKeyInTz(new Date(), tz);

  const empWhere: Prisma.EmployeeWhereInput = { status: "ACTIVE" };
  if (isAdminRole(session.roleCode)) {
    if (employeeId) empWhere.id = employeeId;
  } else if (session.roleCode === "MANAGER" && session.employeeId) {
    empWhere.OR = [
      { reportingManagerId: session.employeeId },
      { id: session.employeeId },
    ];
    if (employeeId) empWhere.id = employeeId;
  } else if (session.employeeId) {
    empWhere.id = session.employeeId;
  } else {
    return NextResponse.json({ records: [], todaySummary: null, rule });
  }

  const attWhere: Prisma.AttendanceWhereInput = {
    employee: empWhere,
  };
  if (dateKey) {
    attWhere.dateKey = dateKey;
  } else if (month) {
    attWhere.dateKey = { startsWith: month };
  }

  const [employees, records, todayRecords] = await Promise.all([
    prisma.employee.findMany({
      where: empWhere,
      select: {
        id: true,
        employeeCode: true,
        fullName: true,
        designation: true,
        joiningDate: true,
        department: { select: { name: true } },
      },
      orderBy: { fullName: "asc" },
    }),
    prisma.attendance.findMany({
      where: attWhere,
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            department: { select: { name: true } },
          },
        },
      },
      orderBy: [{ dateKey: "desc" }, { createdAt: "desc" }],
      take: 200,
    }),
    prisma.attendance.findMany({
      where: { dateKey: todayKey, employee: empWhere },
    }),
  ]);

  const todayMap = new Map(todayRecords.map((r) => [r.employeeId, r]));
  let presentToday = 0;
  let lateToday = 0;
  let halfDayToday = 0;
  let absentToday = 0;
  let overtimeToday = 0;

  const eligibleEmployees = employees.filter(
    (emp) => getDateKeyInTz(emp.joiningDate, tz) <= todayKey
  );

  const roster = eligibleEmployees.map((emp) => {
    const rec = todayMap.get(emp.id) || null;
    if (!rec) {
      absentToday += 1;
    } else {
      if (rec.status === "PRESENT") presentToday += 1;
      else if (rec.status === "LATE") lateToday += 1;
      else if (rec.status === "HALF_DAY") halfDayToday += 1;
      if (rec.overtimeHours > 0) overtimeToday += 1;
    }
    return {
      ...emp,
      todayAttendance: rec,
    };
  });

  return NextResponse.json({
    todayKey,
    rule,
    records,
    roster,
    todaySummary: {
      totalEmployees: eligibleEmployees.length,
      presentToday,
      lateToday,
      halfDayToday,
      absentToday,
      overtimeToday,
    },
  });
}
