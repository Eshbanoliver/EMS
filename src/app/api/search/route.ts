import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const q = request.nextUrl.searchParams.get("q")?.trim() || "";
  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  const results: {
    type: string;
    id: string;
    title: string;
    subtitle: string;
    href: string;
  }[] = [];

  if (isAdminRole(session.roleCode)) {
    const [emps, tasks, clients, leads] = await Promise.all([
      prisma.employee.findMany({
        where: {
          OR: [
            { fullName: { contains: q, mode: "insensitive" } },
            { employeeCode: { contains: q, mode: "insensitive" } },
          ],
        },
        take: 5,
      }),
      prisma.task.findMany({
        where: {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { taskCode: { contains: q, mode: "insensitive" } },
          ],
        },
        take: 5,
      }),
      prisma.client.findMany({
        where: {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { companyName: { contains: q, mode: "insensitive" } },
          ],
        },
        take: 5,
      }),
      prisma.lead.findMany({
        where: {
          OR: [
            { customerName: { contains: q, mode: "insensitive" } },
            { company: { contains: q, mode: "insensitive" } },
          ],
        },
        take: 5,
      }),
    ]);

    emps.forEach((e) =>
      results.push({
        type: "Employee",
        id: e.id,
        title: e.fullName,
        subtitle: `${e.employeeCode} · ${e.designation}`,
        href: `/admin/employees/${e.id}`,
      })
    );
    tasks.forEach((t) =>
      results.push({
        type: "Task",
        id: t.id,
        title: t.title,
        subtitle: `${t.taskCode} · ${t.status}`,
        href: "/admin/tasks",
      })
    );
    clients.forEach((c) =>
      results.push({
        type: "Client",
        id: c.id,
        title: c.companyName,
        subtitle: `${c.clientCode} · ${c.name}`,
        href: "/admin/clients",
      })
    );
    leads.forEach((l) =>
      results.push({
        type: "Lead",
        id: l.id,
        title: l.customerName,
        subtitle: `${l.leadCode} · ${l.company}`,
        href: "/admin/work-updates",
      })
    );
  } else if (session.roleCode === "MANAGER") {
    const tasks = await prisma.task.findMany({
      where: {
        title: { contains: q, mode: "insensitive" },
        OR: [
          { assignedById: session.employeeId || undefined },
          { assignedTo: { reportingManagerId: session.employeeId || undefined } },
        ],
      },
      take: 6,
    });
    tasks.forEach((t) =>
      results.push({
        type: "Task",
        id: t.id,
        title: t.title,
        subtitle: `${t.taskCode} · ${t.status}`,
        href: "/manager/tasks",
      })
    );
  } else if (session.roleCode === "EMPLOYEE" && session.employeeId) {
    const tasks = await prisma.task.findMany({
      where: {
        assignedToId: session.employeeId,
        title: { contains: q, mode: "insensitive" },
      },
      take: 6,
    });
    tasks.forEach((t) =>
      results.push({
        type: "Task",
        id: t.id,
        title: t.title,
        subtitle: `${t.taskCode} · ${t.status}`,
        href: "/employee/tasks",
      })
    );
  } else if (session.roleCode === "TELEMARKETING" && session.employeeId) {
    const leads = await prisma.lead.findMany({
      where: {
        assignedToId: session.employeeId,
        OR: [
          { customerName: { contains: q, mode: "insensitive" } },
          { company: { contains: q, mode: "insensitive" } },
        ],
      },
      take: 6,
    });
    leads.forEach((l) =>
      results.push({
        type: "Lead",
        id: l.id,
        title: l.customerName,
        subtitle: `${l.leadCode} · ${l.status}`,
        href: "/telemarketing/leads",
      })
    );
  } else if (session.roleCode === "CUSTOMER" && session.clientId) {
    const orders = await prisma.order.findMany({
      where: {
        clientId: session.clientId,
        title: { contains: q, mode: "insensitive" },
      },
      take: 6,
    });
    orders.forEach((o) =>
      results.push({
        type: "Order",
        id: o.id,
        title: o.title,
        subtitle: `${o.orderCode} · ${o.status}`,
        href: "/customer",
      })
    );
  }

  return NextResponse.json({ results });
}
