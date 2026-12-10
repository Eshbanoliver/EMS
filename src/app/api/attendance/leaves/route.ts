import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { leaveRequestSchema } from "@/lib/validations";
import { z } from "zod";

export async function GET() {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const where = isAdminRole(session.roleCode)
    ? {}
    : session.roleCode === "MANAGER" && session.employeeId
      ? {
          OR: [
            { employeeId: session.employeeId },
            { employee: { reportingManagerId: session.employeeId } },
          ],
        }
      : session.employeeId
        ? { employeeId: session.employeeId }
        : { employeeId: "__none__" };

  const leaves = await prisma.leaveRequest.findMany({
    where,
    include: {
      employee: { select: { id: true, employeeCode: true, fullName: true } },
      reviewedBy: { select: { id: true, fullName: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ leaves });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  if (!auth.session.employeeId) {
    return NextResponse.json({ error: "Employee profile required" }, { status: 400 });
  }

  const body = await request.json();
  const parsed = leaveRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  const leave = await prisma.leaveRequest.create({
    data: {
      employeeId: auth.session.employeeId,
      leaveType: parsed.data.leaveType,
      startDate: new Date(parsed.data.startDate),
      endDate: new Date(parsed.data.endDate),
      daysCount: parsed.data.daysCount,
      reason: parsed.data.reason,
    },
  });

  return NextResponse.json({ leave }, { status: 201 });
}

const reviewSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["APPROVED", "REJECTED"]),
  reviewNote: z.string().trim().optional(),
});

export async function PATCH(request: NextRequest) {
  const auth = await requireApiAuth({ roles: ["SUPER_ADMIN", "ADMIN", "MANAGER"] });
  if (!auth.ok) return auth.response;

  const body = await request.json();
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  const leave = await prisma.leaveRequest.update({
    where: { id: parsed.data.id },
    data: {
      status: parsed.data.status,
      reviewedById: auth.session.userId,
      reviewedAt: new Date(),
      reviewNote: parsed.data.reviewNote || null,
    },
  });

  return NextResponse.json({ leave });
}
