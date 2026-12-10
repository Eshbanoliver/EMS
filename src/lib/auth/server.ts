import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import type { RoleCode } from "@prisma/client";
import {
  SESSION_COOKIE_NAME,
  verifySessionToken,
  getRoleDashboardPath,
  type SessionPayload,
} from "./session";
import { hasPermission, type PermissionCode } from "@/lib/permissions/rbac";

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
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
