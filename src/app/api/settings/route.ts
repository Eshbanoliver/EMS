import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { z } from "zod";
import { logActivity } from "@/lib/utils/audit";

export async function GET() {
  const auth = await requireApiAuth({ permission: "settings:manage" });
  if (!auth.ok) return auth.response;

  const [settings, rule, holidays, departments] = await Promise.all([
    prisma.systemSetting.findMany({ orderBy: { key: "asc" } }),
    prisma.attendanceRule.findFirst({ where: { isDefault: true } }),
    prisma.holiday.findMany({ orderBy: { dateKey: "asc" } }),
    prisma.department.findMany({ orderBy: { name: "asc" } }),
  ]);

  return NextResponse.json({ settings, rule, holidays, departments });
}

const settingUpdateSchema = z.object({
  settings: z.array(
    z.object({
      key: z.string().min(1),
      value: z.string(),
    })
  ),
});

export async function PUT(request: NextRequest) {
  const auth = await requireApiAuth({ permission: "settings:manage" });
  if (!auth.ok) return auth.response;

  const body = await request.json();
  const parsed = settingUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  for (const s of parsed.data.settings) {
    await prisma.systemSetting.upsert({
      where: { key: s.key },
      update: { value: s.value },
      create: { key: s.key, value: s.value },
    });
  }

  await logActivity({
    userId: auth.session.userId,
    action: "UPDATE_SETTINGS",
    entityType: "SystemSetting",
    entityId: "bulk",
  });

  return NextResponse.json({ success: true });
}
