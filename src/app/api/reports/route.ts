import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth({
    roles: ["SUPER_ADMIN", "ADMIN", "MANAGER"],
  });
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const sp = request.nextUrl.searchParams;
  const type = sp.get("type") || "employee-performance";
  const from = sp.get("from") || "";
  const to = sp.get("to") || "";

  const isAdmin = isAdminRole(session.roleCode);
  const empScope =
    !isAdmin && session.employeeId
      ? {
          OR: [
            { id: session.employeeId },
            { reportingManagerId: session.employeeId },
          ],
        }
      : {};

  const dateFilter =
    from || to
      ? {
          ...(from ? { gte: new Date(from) } : {}),
          ...(to ? { lte: new Date(to + "T23:59:59Z") } : {}),
        }
      : undefined;

  const dateKeyFilter =
    from || to
      ? {
          ...(from ? { gte: from } : {}),
          ...(to ? { lte: to } : {}),
        }
      : undefined;

  switch (type) {
    case "employee-performance": {
      const emps = await prisma.employee.findMany({
        where: empScope,
        include: {
          department: { select: { name: true } },
          assignedTasks: {
            where: dateFilter ? { createdAt: dateFilter } : undefined,
          },
          attendances: {
            where: dateKeyFilter ? { dateKey: dateKeyFilter } : undefined,
          },
        },
      });
      return NextResponse.json({
        type,
        headers: ["Employee ID", "Name", "Department", "Total Tasks", "Completed", "Overdue", "Attendance Days"],
        rows: emps.map((e) => [
          e.employeeCode,
          e.fullName,
          e.department.name,
          e.assignedTasks.length,
          e.assignedTasks.filter((t) => t.status === "COMPLETED").length,
          e.assignedTasks.filter((t) => t.status === "OVERDUE").length,
          e.attendances.length,
        ]),
      });
    }

    case "attendance":
    case "late-arrivals":
    case "absence":
    case "overtime": {
      const records = await prisma.attendance.findMany({
        where: {
          employee: empScope,
          ...(dateKeyFilter ? { dateKey: dateKeyFilter } : {}),
          ...(type === "late-arrivals" ? { status: "LATE" } : {}),
          ...(type === "absence" ? { status: "ABSENT" } : {}),
          ...(type === "overtime" ? { overtimeHours: { gt: 0 } } : {}),
        },
        include: {
          employee: {
            select: {
              employeeCode: true,
              fullName: true,
              department: { select: { name: true } },
            },
          },
        },
        orderBy: { dateKey: "desc" },
        take: 300,
      });

      return NextResponse.json({
        type,
        headers: ["Date", "Employee ID", "Name", "Department", "Status", "Working Hrs", "Overtime Hrs"],
        rows: records.map((r) => [
          r.dateKey,
          r.employee.employeeCode,
          r.employee.fullName,
          r.employee.department.name,
          r.status,
          r.workingHours,
          r.overtimeHours,
        ]),
      });
    }

    case "monthly-salary": {
      if (!isAdmin) {
        return NextResponse.json({ error: "Admin only report" }, { status: 403 });
      }
      const payslips = await prisma.payslip.findMany({
        include: {
          employee: {
            select: {
              employeeCode: true,
              fullName: true,
              department: { select: { name: true } },
            },
          },
        },
        orderBy: [{ year: "desc" }, { month: "desc" }],
        take: 200,
      });
      return NextResponse.json({
        type,
        headers: ["Period", "Employee ID", "Name", "Department", "Base Salary", "Overtime Pay", "Penalties", "Net Salary"],
        rows: payslips.map((p) => [
          `${String(p.month).padStart(2, "0")}/${p.year}`,
          p.employee.employeeCode,
          p.employee.fullName,
          p.employee.department.name,
          p.baseSalary,
          p.overtimePay,
          p.latePenalty + p.halfDayDeduction + p.unpaidLeaveDeduction,
          p.netSalary,
        ]),
      });
    }

    case "task-completion":
    case "overdue-tasks": {
      const tasks = await prisma.task.findMany({
        where: {
          assignedTo: empScope,
          ...(dateFilter ? { createdAt: dateFilter } : {}),
          ...(type === "overdue-tasks" ? { status: "OVERDUE" } : {}),
        },
        include: {
          assignedTo: { select: { employeeCode: true, fullName: true } },
        },
        orderBy: { deliveryDeadline: "asc" },
      });
      return NextResponse.json({
        type,
        headers: ["Task Code", "Title", "Assignee", "Priority", "Status", "Progress %", "Deadline"],
        rows: tasks.map((t) => [
          t.taskCode,
          t.title,
          t.assignedTo.fullName,
          t.priority,
          t.status,
          t.progress,
          t.deliveryDeadline.toISOString().slice(0, 10),
        ]),
      });
    }

    case "department-performance": {
      const depts = await prisma.department.findMany({
        include: {
          employees: {
            include: { assignedTasks: true },
          },
        },
      });
      return NextResponse.json({
        type,
        headers: ["Code", "Department", "Headcount", "Total Tasks", "Completed Tasks", "Completion Rate %"],
        rows: depts.map((d) => {
          const tasks = d.employees.flatMap((e) => e.assignedTasks);
          const comp = tasks.filter((t) => t.status === "COMPLETED").length;
          const rate = tasks.length > 0 ? Math.round((comp / tasks.length) * 100) : 0;
          return [d.code, d.name, d.employees.length, tasks.length, comp, rate];
        }),
      });
    }

    case "telemarketing-performance": {
      const leads = await prisma.lead.findMany({
        where: dateFilter ? { createdAt: dateFilter } : undefined,
        include: {
          assignedTo: { select: { fullName: true } },
          callLogs: true,
        },
      });
      return NextResponse.json({
        type,
        headers: ["Lead Code", "Customer", "Company", "Agent", "Status", "Calls", "Est. Value"],
        rows: leads.map((l) => [
          l.leadCode,
          l.customerName,
          l.company,
          l.assignedTo?.fullName || "Unassigned",
          l.status,
          l.callLogs.length,
          l.estimatedValue,
        ]),
      });
    }

    case "client-revenue": {
      const clients = await prisma.client.findMany({
        include: { orders: { include: { payments: true } } },
      });
      return NextResponse.json({
        type,
        headers: ["Client Code", "Company", "Contact", "Orders", "Total Value", "Paid", "Pending"],
        rows: clients.map((c) => {
          const val = c.orders.reduce((s, o) => s + o.orderValue, 0);
          const paid = c.orders.reduce(
            (s, o) =>
              s + o.payments.filter((p) => p.status === "PAID").reduce((ps, p) => ps + p.amount, 0),
            0
          );
          return [c.clientCode, c.companyName, c.name, c.orders.length, val, paid, Math.max(0, val - paid)];
        }),
      });
    }

    case "order-performance":
    default: {
      const orders = await prisma.order.findMany({
        where: dateFilter ? { orderDate: dateFilter } : undefined,
        include: {
          client: { select: { companyName: true } },
          assignedEmployee: { select: { fullName: true } },
        },
        orderBy: { orderDate: "desc" },
      });
      return NextResponse.json({
        type: "order-performance",
        headers: ["Order Code", "Title", "Client", "Owner", "Value", "Status", "Progress %", "Delivery Date"],
        rows: orders.map((o) => [
          o.orderCode,
          o.title,
          o.client.companyName,
          o.assignedEmployee?.fullName || "Unassigned",
          o.orderValue,
          o.status,
          o.progress,
          o.deliveryDate.toISOString().slice(0, 10),
        ]),
      });
    }
  }
}
