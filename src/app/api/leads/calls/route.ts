import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { callLogSchema } from "@/lib/validations";
import { logActivity } from "@/lib/utils/audit";

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;

  if (!session.employeeId) {
    return NextResponse.json({ error: "Employee profile required" }, { status: 400 });
  }

  const body = await request.json();
  const parsed = callLogSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  const d = parsed.data;
  const result = await prisma.$transaction(async (tx) => {
    const callLog = await tx.callLog.create({
      data: {
        leadId: d.leadId,
        callerId: session.employeeId!,
        outcome: d.outcome,
        durationMinutes: d.durationMinutes,
        notes: d.notes || null,
      },
    });

    const lead = await tx.lead.update({
      where: { id: d.leadId },
      data: {
        status: d.outcome,
        lastContactDate: new Date(),
        nextFollowUp: d.nextFollowUp ? new Date(d.nextFollowUp) : undefined,
        notes: d.notes || undefined,
      },
    });

    return { callLog, lead };
  });

  await logActivity({
    userId: session.userId,
    action: "LOG_CALL",
    entityType: "Lead",
    entityId: d.leadId,
    details: { outcome: d.outcome, durationMinutes: d.durationMinutes },
  });

  return NextResponse.json(result, { status: 201 });
}
