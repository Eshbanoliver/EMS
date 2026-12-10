import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { reminderSchema } from "@/lib/validations";
import { z } from "zod";

export async function GET() {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const reminders = await prisma.reminder.findMany({
    where: { userId: auth.session.userId },
    include: {
      lead: { select: { id: true, leadCode: true, customerName: true, company: true } },
    },
    orderBy: [{ isCompleted: "asc" }, { remindAt: "asc" }],
  });

  return NextResponse.json({ reminders });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const body = await request.json();
  const parsed = reminderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  const reminder = await prisma.reminder.create({
    data: {
      userId: auth.session.userId,
      leadId: parsed.data.leadId || null,
      title: parsed.data.title,
      description: parsed.data.description || null,
      remindAt: new Date(parsed.data.remindAt),
      priority: parsed.data.priority,
    },
  });

  return NextResponse.json({ reminder }, { status: 201 });
}

const toggleSchema = z.object({
  id: z.string().min(1),
  isCompleted: z.boolean(),
});

export async function PATCH(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const body = await request.json();
  const parsed = toggleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  const existing = await prisma.reminder.findUnique({ where: { id: parsed.data.id } });
  if (!existing || existing.userId !== auth.session.userId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const reminder = await prisma.reminder.update({
    where: { id: parsed.data.id },
    data: {
      isCompleted: parsed.data.isCompleted,
      completedAt: parsed.data.isCompleted ? new Date() : null,
    },
  });

  return NextResponse.json({ reminder });
}
