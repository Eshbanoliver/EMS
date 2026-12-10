import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { attendanceRuleSchema } from "@/lib/validations";
import { logActivity } from "@/lib/utils/audit";

export async function GET() {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const rule = await prisma.attendanceRule.findFirst({
    where: { isDefault: true },
  });
  return NextResponse.json({ rule });
}

export async function PUT(request: NextRequest) {
  const auth = await requireApiAuth({ permission: "attendance:configure" });
  if (!auth.ok) return auth.response;

  const body = await request.json();
  const parsed = attendanceRuleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid rule payload" },
      { status: 400 }
    );
  }

  const existing = await prisma.attendanceRule.findFirst({
    where: { isDefault: true },
  });

  const rule = existing
    ? await prisma.attendanceRule.update({
        where: { id: existing.id },
        data: parsed.data,
      })
    : await prisma.attendanceRule.create({
        data: {
          name: "Default Corporate Policy",
          isDefault: true,
          ...parsed.data,
        },
      });

  await logActivity({
    userId: auth.session.userId,
    action: "UPDATE_ATTENDANCE_RULES",
    entityType: "AttendanceRule",
    entityId: rule.id,
  });

  return NextResponse.json({ rule });
}
