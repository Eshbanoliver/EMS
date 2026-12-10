import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import type { RoleCode } from "@prisma/client";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/db/prisma";
import { getRoleDashboardPath, type SessionPayload } from "./session";
import { hasPermission, type PermissionCode } from "@/lib/permissions/rbac";

export async function getSession(): Promise<SessionPayload | null> {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user: authUser },
      error,
    } = await supabase.auth.getUser();

    if (error || !authUser) {
      return null;
    }

    let dbUser = await prisma.user.findFirst({
      where: {
        OR: [
          { authUserId: authUser.id },
          ...(authUser.email ? [{ email: authUser.email.toLowerCase() }] : []),
        ],
      },
      include: {
        employee: { select: { id: true, status: true } },
        client: { select: { id: true } },
      },
    });

    if (
      !dbUser ||
      !dbUser.isActive ||
      dbUser.employee?.status === "PENDING_APPROVAL" ||
      dbUser.employee?.status === "REJECTED"
    ) {
      return null;
    }

    if (!dbUser.authUserId) {
      dbUser = await prisma.user.update({
        where: { id: dbUser.id },
        data: { authUserId: authUser.id },
        include: {
          employee: { select: { id: true, status: true } },
          client: { select: { id: true } },
        },
      });
    }

    return {
      userId: dbUser.id,
      authUserId: authUser.id,
      username: dbUser.username,
      email: dbUser.email,
      fullName: dbUser.fullName,
      roleCode: dbUser.roleCode,
      employeeId: dbUser.employee?.id ?? null,
      clientId: dbUser.client?.id ?? null,
    };
  } catch {
    return null;
  }
}

export async function requirePageSession(
  allowedRoles?: RoleCode[]
): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  if (allowedRoles && !allowedRoles.includes(session.roleCode)) {
    redirect(getRoleDashboardPath(session.roleCode));
  }
  return session;
}

export type AuthCheckResult =
  | { ok: true; session: SessionPayload }
  | { ok: false; response: NextResponse };

export async function requireApiAuth(options?: {
  roles?: RoleCode[];
  permission?: PermissionCode;
}): Promise<AuthCheckResult> {
  const session = await getSession();
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      ),
    };
  }

  if (options?.roles && !options.roles.includes(session.roleCode)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Forbidden: insufficient role privileges" },
        { status: 403 }
      ),
    };
  }

  if (
    options?.permission &&
    !hasPermission(session.roleCode, options.permission)
  ) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: `Forbidden: missing permission ${options.permission}` },
        { status: 403 }
      ),
    };
  }

  return { ok: true, session };
}
