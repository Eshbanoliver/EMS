import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { getDateKeyInTz } from "@/lib/calculations/attendance";
import { sanitizeEmployeeForRole } from "@/lib/permissions/rbac";
import { subMonths, format } from "date-fns";

export async function GET() {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const rule = await prisma.attendanceRule.findFirst({ where: { isDefault: true } });
  const tz = rule?.timezone || "Asia/Kolkata";
  const todayKey = getDateKeyInTz(new Date(), tz);
  const now = new Date();

  if (isAdminRole(session.roleCode)) {
    const [
      totalEmployees,
      activeEmployees,
      totalTasks,
      completedTasks,
      pendingTasks,
      overdueTasks,
      todayAttendance,
      totalClients,
      activeOrders,
      pendingFeedback,
      departments,
      recentActivities,
      recentEmployees,
      upcomingDeadlines,
      latestFeedback,
      allTasks,
      allOrders,
    ] = await Promise.all([
      prisma.employee.count(),
      prisma.employee.count({ where: { status: "ACTIVE" } }),
      prisma.task.count(),
      prisma.task.count({ where: { status: "COMPLETED" } }),
      prisma.task.count({
        where: { status: { in: ["NOT_STARTED", "PENDING", "ACCEPTED", "IN_PROGRESS", "UNDER_REVIEW"] } },
      }),
      prisma.task.count({
        where: { OR: [{ status: "OVERDUE" }, { deliveryDeadline: { lt: now }, status: { not: "COMPLETED" } }] },
      }),
      prisma.attendance.findMany({ where: { dateKey: todayKey } }),
      prisma.client.count({ where: { status: { not: "ARCHIVED" } } }),
      prisma.order.count({ where: { status: { in: ["PENDING", "IN_PROGRESS", "OVERDUE"] } } }),
      prisma.feedback.count({ where: { status: { in: ["PENDING", "URGENT"] } } }),
      prisma.department.findMany({ include: { _count: { select: { employees: true } } } }),
      prisma.activityLog.findMany({
        include: { user: { select: { fullName: true, roleCode: true } } },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      prisma.employee.findMany({
        include: { department: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: 6,
      }),
      prisma.task.findMany({
        where: { status: { not: "COMPLETED" } },
        include: { assignedTo: { select: { fullName: true } } },
        orderBy: { deliveryDeadline: "asc" },
        take: 6,
      }),
      prisma.feedback.findMany({
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      prisma.task.findMany({
        select: { status: true, createdAt: true, assignedTo: { select: { fullName: true } } },
      }),
      prisma.order.findMany({
        select: { status: true, orderValue: true, orderDate: true },
      }),
    ]);

    const presentToday = todayAttendance.filter((a) => a.status === "PRESENT").length;
    const lateToday = todayAttendance.filter((a) => a.status === "LATE").length;
    const absentToday = Math.max(0, activeEmployees - todayAttendance.length);

    // Build last 6 months attendance & workload charts from DB
    const months = Array.from({ length: 6 }).map((_, idx) =>
      subMonths(now, 5 - idx)
    );
    const monthlyAttendance = await Promise.all(
      months.map(async (m) => {
        const prefix = format(m, "yyyy-MM");
        const recs = await prisma.attendance.findMany({
          where: { dateKey: { startsWith: prefix } },
          select: { status: true },
        });
        return {
          month: format(m, "MMM"),
          present: recs.filter((r) => r.status === "PRESENT").length,
          late: recs.filter((r) => r.status === "LATE").length,
          halfDay: recs.filter((r) => r.status === "HALF_DAY").length,
        };
      })
    );

    const monthlyWorkload = months.map((m) => {
      const prefix = format(m, "yyyy-MM");
      const monthTasks = allTasks.filter(
        (t) => format(t.createdAt, "yyyy-MM") === prefix
      );
      const monthOrders = allOrders.filter(
        (o) => format(o.orderDate, "yyyy-MM") === prefix
      );
      return {
        month: format(m, "MMM"),
        tasks: monthTasks.length,
        orders: monthOrders.length,
        revenue: monthOrders.reduce((s, o) => s + o.orderValue, 0),
      };
    });

    // Employee performance chart (completed vs total)
    const empPerfMap = new Map<string, { name: string; completed: number; active: number }>();
    for (const t of allTasks) {
      const name = t.assignedTo.fullName;
      const cur = empPerfMap.get(name) || { name, completed: 0, active: 0 };
      if (t.status === "COMPLETED") cur.completed += 1;
      else cur.active += 1;
      empPerfMap.set(name, cur);
    }

    return NextResponse.json({
      role: "ADMIN",
      kpis: {
        totalEmployees,
        activeEmployees,
        totalTasks,
        completedTasks,
        pendingTasks,
        overdueTasks,
        presentToday,
        absentToday,
        lateToday,
        totalClients,
        activeOrders,
        pendingFeedback,
      },
      charts: {
        departmentDistribution: departments.map((d) => ({
          name: d.name,
          value: d._count.employees,
        })),
        taskCompletion: [
          { status: "Completed", count: completedTasks },
          { status: "Pending/Active", count: pendingTasks },
          { status: "Overdue", count: overdueTasks },
        ],
        monthlyAttendance,
        employeePerformance: Array.from(empPerfMap.values()).slice(0, 8),
        monthlyWorkload,
        clientOrderStats: [
          {
            status: "Pending",
            count: allOrders.filter((o) => o.status === "PENDING").length,
          },
          {
            status: "In Progress",
            count: allOrders.filter((o) => o.status === "IN_PROGRESS").length,
          },
          {
            status: "Completed",
            count: allOrders.filter((o) => o.status === "COMPLETED").length,
          },
          {
            status: "Overdue",
            count: allOrders.filter((o) => o.status === "OVERDUE").length,
          },
        ],
      },
      recentActivities,
      recentEmployees: recentEmployees.map((e) =>
        sanitizeEmployeeForRole(e, session.roleCode, session.employeeId)
      ),
      upcomingDeadlines,
      latestFeedback,
    });
  }

  if (session.roleCode === "MANAGER") {
    const teamWhere = session.employeeId
      ? { OR: [{ reportingManagerId: session.employeeId }, { id: session.employeeId }] }
      : {};
    const teamMembers = await prisma.employee.findMany({
      where: { status: "ACTIVE", ...teamWhere },
      select: { id: true, employeeCode: true, fullName: true, designation: true },
    });
    const teamIds = teamMembers.map((m) => m.id);

    const [todayAtt, teamTasks, recentLogs] = await Promise.all([
      prisma.attendance.findMany({
        where: { dateKey: todayKey, employeeId: { in: teamIds } },
      }),
      prisma.task.findMany({
        where: {
          OR: [
            { assignedToId: { in: teamIds } },
            ...(session.employeeId ? [{ assignedById: session.employeeId }] : []),
          ],
        },
        include: { assignedTo: { select: { id: true, fullName: true } } },
        orderBy: { deliveryDeadline: "asc" },
      }),
      prisma.activityLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 10,
        include: { user: { select: { fullName: true } } },
      }),
    ]);

    const completedTasks = teamTasks.filter((t) => t.status === "COMPLETED").length;
    const overdueTasks = teamTasks.filter(
      (t) => t.status === "OVERDUE" || (t.deliveryDeadline < now && t.status !== "COMPLETED")
    ).length;
    const pendingTasks = teamTasks.length - completedTasks - overdueTasks;
    const teamPerformance =
      teamTasks.length > 0 ? Math.round((completedTasks / teamTasks.length) * 100) : 0;

    return NextResponse.json({
      role: "MANAGER",
      kpis: {
        totalTeamMembers: teamMembers.length,
        presentToday: todayAtt.filter((a) => a.status === "PRESENT").length,
        lateToday: todayAtt.filter((a) => a.status === "LATE").length,
        absentToday: Math.max(0, teamMembers.length - todayAtt.length),
        assignedTasks: teamTasks.length,
        completedTasks,
        pendingTasks,
        overdueTasks,
        teamPerformance,
      },
      teamTasks,
      teamMembers,
      recentLogs,
    });
  }

  if (session.roleCode === "EMPLOYEE") {
    if (!session.employeeId) {
      return NextResponse.json({ role: "EMPLOYEE", kpis: {}, tasks: [] });
    }
    const monthPrefix = todayKey.slice(0, 7);
    const [employee, todayRecord, monthAtt, myTasks, latestPayslip, notifications] =
      await Promise.all([
        prisma.employee.findUnique({
          where: { id: session.employeeId },
          include: { department: true, reportingManager: { select: { fullName: true } } },
        }),
        prisma.attendance.findUnique({
          where: { employeeId_dateKey: { employeeId: session.employeeId, dateKey: todayKey } },
        }),
        prisma.attendance.findMany({
          where: { employeeId: session.employeeId, dateKey: { startsWith: monthPrefix } },
        }),
        prisma.task.findMany({
          where: { assignedToId: session.employeeId },
          include: { assignedBy: { select: { fullName: true } } },
          orderBy: { deliveryDeadline: "asc" },
        }),
        prisma.payslip.findFirst({
          where: { employeeId: session.employeeId },
          orderBy: [{ year: "desc" }, { month: "desc" }],
        }),
        prisma.notification.findMany({
          where: { userId: session.userId },
          orderBy: { createdAt: "desc" },
          take: 5,
        }),
      ]);

    const attendedDays = monthAtt.filter(
      (a) => a.status === "PRESENT" || a.status === "LATE" || a.status === "HALF_DAY"
    ).length;
    const elapsedDaysInMonth = Math.max(1, Number(todayKey.slice(8, 10)));
    const attendancePercentage = Math.min(
      100,
      Math.round((attendedDays / elapsedDaysInMonth) * 100)
    );

    const completedTasks = myTasks.filter((t) => t.status === "COMPLETED").length;
    const overdueTasks = myTasks.filter(
      (t) => t.status === "OVERDUE" || (t.deliveryDeadline < now && t.status !== "COMPLETED")
    ).length;
    const pendingTasks = myTasks.length - completedTasks - overdueTasks;

    return NextResponse.json({
      role: "EMPLOYEE",
      kpis: {
        todayStatus: todayRecord?.status || "NOT_CHECKED_IN",
        checkInTime: todayRecord?.checkInTime || null,
        checkOutTime: todayRecord?.checkOutTime || null,
        workingHours: todayRecord?.workingHours || 0,
        totalTasks: myTasks.length,
        completedTasks,
        pendingTasks,
        overdueTasks,
        attendancePercentage,
      },
      employee: employee
        ? sanitizeEmployeeForRole(employee, session.roleCode, session.employeeId)
        : null,
      tasks: myTasks,
      latestPayslip,
      notifications,
    });
  }

  if (session.roleCode === "TELEMARKETING") {
    const empFilter = session.employeeId ? { assignedToId: session.employeeId } : {};
    const callerFilter = session.employeeId ? { callerId: session.employeeId } : {};

    const [leads, calls, reminders] = await Promise.all([
      prisma.lead.findMany({ where: empFilter, orderBy: { updatedAt: "desc" } }),
      prisma.callLog.findMany({
        where: callerFilter,
        include: { lead: { select: { customerName: true, company: true } } },
        orderBy: { calledAt: "desc" },
      }),
      prisma.reminder.findMany({
        where: { userId: session.userId, isCompleted: false },
        orderBy: { remindAt: "asc" },
      }),
    ]);

    const todayCalls = calls.filter(
      (c) => getDateKeyInTz(c.calledAt, tz) === todayKey
    );
    const convertedLeads = leads.filter((l) => l.status === "CONVERTED").length;
    const conversionRate =
      leads.length > 0 ? Math.round((convertedLeads / leads.length) * 1000) / 10 : 0;

    return NextResponse.json({
      role: "TELEMARKETING",
      kpis: {
        totalCallsToday: todayCalls.length,
        connectedCalls: calls.length,
        followUps: leads.filter((l) => l.status === "FOLLOW_UP").length,
        interestedLeads: leads.filter((l) => l.status === "INTERESTED").length,
        convertedLeads,
        conversionRate,
        pendingReminders: reminders.length,
      },
      recentCalls: calls.slice(0, 8),
      leadsByStatus: [
        "NEW",
        "CONTACTED",
        "FOLLOW_UP",
        "INTERESTED",
        "NOT_INTERESTED",
        "CONVERTED",
        "CLOSED",
      ].map((status) => ({
        status,
        count: leads.filter((l) => l.status === status).length,
      })),
    });
  }

  // CUSTOMER
  const client = session.clientId
    ? await prisma.client.findUnique({
        where: { id: session.clientId },
        include: {
          assignedEmployee: { select: { fullName: true, email: true, phone: true } },
        },
      })
    : null;

  const [orders, tickets] = await Promise.all([
    session.clientId
      ? prisma.order.findMany({
          where: { clientId: session.clientId },
          include: { payments: true },
          orderBy: { orderDate: "desc" },
        })
      : [],
    prisma.supportTicket.findMany({
      where: {
        OR: [
          { createdByUserId: session.userId },
          ...(session.clientId ? [{ clientId: session.clientId }] : []),
        ],
      },
      orderBy: { updatedAt: "desc" },
      take: 10,
    }),
  ]);

  const activeOrders = orders.filter((o) =>
    ["PENDING", "IN_PROGRESS", "OVERDUE"].includes(o.status)
  ).length;
  const totalValue = orders.reduce((s, o) => s + o.orderValue, 0);
  const totalPaid = orders.reduce(
    (s, o) =>
      s +
      o.payments.filter((p) => p.status === "PAID").reduce((ps, p) => ps + p.amount, 0),
    0
  );
  const pendingPayments = Math.max(0, totalValue - totalPaid);
  const openTickets = tickets.filter((t) =>
    ["OPEN", "IN_PROGRESS", "WAITING_FOR_CUSTOMER"].includes(t.status)
  ).length;

  return NextResponse.json({
    role: "CUSTOMER",
    kpis: {
      activeOrders,
      completedOrders: orders.filter((o) => o.status === "COMPLETED").length,
      pendingPayments,
      totalPaid,
      openTickets,
    },
    client,
    orders,
    tickets,
  });
}
