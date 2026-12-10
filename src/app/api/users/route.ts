import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { createUserSchema } from "@/lib/validations";
import { hashPassword } from "@/lib/auth/password";
import { ensureSupabaseAuthUser } from "@/lib/supabase/auth-sync";
import { logActivity } from "@/lib/utils/audit";

export async function GET() {
  const auth = await requireApiAuth({ permission: "users:manage" });
  if (!auth.ok) return auth.response;

  const users = await prisma.user.findMany({
    select: {
      id: true,
      username: true,
      email: true,
      fullName: true,
      roleCode: true,
      isActive: true,
      lastLoginAt: true,
      createdAt: true,
      employee: { select: { id: true, employeeCode: true, designation: true } },
      client: { select: { id: true, clientCode: true, companyName: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ users });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth({ permission: "users:manage" });
  if (!auth.ok) return auth.response;

  const body = await request.json();
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid user payload" },
      { status: 400 }
    );
  }

  const { username, email, fullName, password, roleCode, isActive } = parsed.data;
  const role = await prisma.role.findUnique({ where: { code: roleCode } });
  if (!role) {
    return NextResponse.json({ error: "Role not configured" }, { status: 400 });
  }

  const existing = await prisma.user.findFirst({
    where: { OR: [{ username }, { email: email.toLowerCase() }] },
  });
  if (existing) {
    return NextResponse.json(
      { error: "Username or email already exists" },
      { status: 409 }
    );
  }

  const authUserId = await ensureSupabaseAuthUser({
    email: email.toLowerCase(),
    password,
    fullName,
    roleCode,
    isActive,
  });

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: {
      authUserId,
      username,
      email: email.toLowerCase(),
      fullName,
      passwordHash,
      roleId: role.id,
      roleCode,
      isActive,
    },
    select: {
      id: true,
      authUserId: true,
      username: true,
      email: true,
      fullName: true,
      roleCode: true,
      isActive: true,
      createdAt: true,
    },
  });

  await logActivity({
    userId: auth.session.userId,
    action: "CREATE_USER",
    entityType: "User",
    entityId: user.id,
  });

  return NextResponse.json({ user }, { status: 201 });
}
