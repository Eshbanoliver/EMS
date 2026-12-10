import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { z } from "zod";
import { logActivity } from "@/lib/utils/audit";

const patchSchema = z.object({
  response: z.string().trim().optional().nullable(),
  status: z.enum(["PENDING", "RESPONDED", "URGENT", "RESOLVED"]).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
  assignedEmployeeId: z.string().optional().nullable(),
  followUpDate: z.string().optional().nullable(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth({ permission: "feedback:respond" });
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  const body = await request.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  const d = parsed.data;
  const feedback = await prisma.feedback.update({
    where: { id },
    data: {
      response: d.response,
      status: d.status ?? (d.response ? "RESPONDED" : undefined),
      priority: d.priority,
      assignedEmployeeId: d.assignedEmployeeId,
      followUpDate: d.followUpDate ? new Date(d.followUpDate) : undefined,
      respondedAt: d.response ? new Date() : undefined,
    },
  });

  await logActivity({
    userId: auth.session.userId,
    action: "RESPOND_FEEDBACK",
    entityType: "Feedback",
    entityId: id,
  });

  return NextResponse.json({ feedback });
}
