import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { updateUserSchema } from "@/lib/validations";
import { hashPassword } from "@/lib/auth/password";
import { syncSupabaseAuthUserMetadata } from "@/lib/supabase/auth-sync";
import { logActivity } from "@/lib/utils/audit";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth({ permission: "users:manage" });
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  const body = await request.json();
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid payload" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  let roleId: string | undefined;
  if (data.roleCode) {
    const role = await prisma.role.findUnique({ where: { code: data.roleCode } });
    if (!role) {
      return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    }
    roleId = role.id;
  }

  const user = await prisma.user.update({
    where: { id },
    data: {
      fullName: data.fullName,
      email: data.email?.toLowerCase(),
      roleCode: data.roleCode,
      roleId,
      isActive: data.isActive,
      passwordHash: data.password ? await hashPassword(data.password) : undefined,
    },
    select: {
      id: true,
      authUserId: true,
      username: true,
      email: true,
      fullName: true,
      roleCode: true,
      isActive: true,
      lastLoginAt: true,
    },
  });

  if (user.authUserId) {
    await syncSupabaseAuthUserMetadata({
      authUserId: user.authUserId,
      email: data.email,
      password: data.password,
      fullName: data.fullName,
      roleCode: data.roleCode,
      isActive: data.isActive,
    });
  }

  await logActivity({
    userId: auth.session.userId,
    action: "UPDATE_USER",
    entityType: "User",
    entityId: id,
  });

  return NextResponse.json({ user });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth({ permission: "users:manage" });
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  if (id === auth.session.userId) {
    return NextResponse.json(
      { error: "Cannot deactivate your own active admin account" },
      { status: 400 }
    );
  }

  const user = await prisma.user.update({
    where: { id },
    data: { isActive: false },
    select: { id: true, authUserId: true, isActive: true },
  });

  if (user.authUserId) {
    await syncSupabaseAuthUserMetadata({
      authUserId: user.authUserId,
      isActive: false,
    });
  }

  await logActivity({
    userId: auth.session.userId,
    action: "DEACTIVATE_USER",
    entityType: "User",
    entityId: id,
  });

  return NextResponse.json({ user });
}
