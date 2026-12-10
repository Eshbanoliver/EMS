import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { z } from "zod";
import { createNotification, logActivity } from "@/lib/utils/audit";

const approveSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  managerNotes: z.string().trim().optional().nullable(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth({ permission: "timesheets:approve" });
  if (!auth.ok) return auth.response;
  const { session } = auth;
  const { id } = await context.params;

  const existing = await prisma.timesheet.findUnique({
    where: { id },
    include: { employee: { select: { userId: true, reportingManagerId: true } } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Timesheet not found" }, { status: 404 });
  }

  if (
    !isAdminRole(session.roleCode) &&
    existing.employee.reportingManagerId !== session.employeeId
  ) {
    return NextResponse.json(
      { error: "Managers can only approve timesheets for their team" },
      { status: 403 }
    );
  }

  const body = await request.json();
  const parsed = approveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  const timesheet = await prisma.timesheet.update({
    where: { id },
    data: {
      status: parsed.data.status,
      approvedById: session.userId,
      approvedAt: new Date(),
      managerNotes: parsed.data.managerNotes || null,
    },
  });

  if (existing.employee.userId) {
    await createNotification({
      userId: existing.employee.userId,
      title: `Timesheet ${parsed.data.status}: ${existing.weekStartDate}`,
      message: parsed.data.managerNotes || `Your timesheet was ${parsed.data.status.toLowerCase()}.`,
      type: parsed.data.status === "APPROVED" ? "success" : "warning",
      link: "/employee/timesheet",
    });
  }

  await logActivity({
    userId: session.userId,
    action: `TIMESHEET_${parsed.data.status}`,
    entityType: "Timesheet",
    entityId: id,
  });

  return NextResponse.json({ timesheet });
}
