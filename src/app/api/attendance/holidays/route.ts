import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { z } from "zod";

const holidaySchema = z.object({
  name: z.string().trim().min(2),
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description: z.string().trim().optional().nullable(),
  isOptional: z.boolean().optional().default(false),
});

export async function GET() {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const holidays = await prisma.holiday.findMany({
    orderBy: { dateKey: "asc" },
  });
  return NextResponse.json({ holidays });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth({ permission: "attendance:configure" });
  if (!auth.ok) return auth.response;

  const body = await request.json();
  const parsed = holidaySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  const holiday = await prisma.holiday.create({
    data: {
      ...parsed.data,
      date: new Date(`${parsed.data.dateKey}T00:00:00Z`),
    },
  });
  return NextResponse.json({ holiday }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireApiAuth({ permission: "attendance:configure" });
  if (!auth.ok) return auth.response;

  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Holiday ID required" }, { status: 400 });
  await prisma.holiday.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
