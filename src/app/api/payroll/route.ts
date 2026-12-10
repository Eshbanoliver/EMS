import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;

  if (!isAdminRole(session.roleCode) && !session.employeeId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const sp = request.nextUrl.searchParams;
  const month = sp.get("month") ? Number(sp.get("month")) : undefined;
  const year = sp.get("year") ? Number(sp.get("year")) : undefined;

  if (isAdminRole(session.roleCode)) {
    const [payrolls, payslips] = await Promise.all([
      prisma.payroll.findMany({
        orderBy: [{ year: "desc" }, { month: "desc" }],
        take: 24,
      }),
      prisma.payslip.findMany({
        where: {
          ...(month ? { month } : {}),
          ...(year ? { year } : {}),
        },
        include: {
          employee: {
            select: {
              id: true,
              employeeCode: true,
              fullName: true,
              designation: true,
              department: { select: { name: true } },
            },
          },
        },
        orderBy: [{ year: "desc" }, { month: "desc" }],
      }),
    ]);

    return NextResponse.json({ payrolls, payslips });
  }

  // Non-admin employees can ONLY view their own payslips
  const payslips = await prisma.payslip.findMany({
    where: {
      employeeId: session.employeeId!,
      ...(month ? { month } : {}),
      ...(year ? { year } : {}),
    },
    include: {
      employee: {
        select: {
          id: true,
          employeeCode: true,
          fullName: true,
          designation: true,
          department: { select: { name: true } },
        },
      },
    },
    orderBy: [{ year: "desc" }, { month: "desc" }],
  });

  return NextResponse.json({ payrolls: [], payslips });
}
