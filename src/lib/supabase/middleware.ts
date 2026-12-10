import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { RoleCode } from "@prisma/client";
import { canAccessPath } from "@/lib/permissions/rbac";
import { getRoleDashboardPath } from "@/lib/auth/paths";

const PROTECTED_PREFIXES = [
  "/admin",
  "/manager",
  "/employee",
  "/telemarketing",
  "/customer",
];

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
          Object.entries(headers || {}).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value)
          );
        },
      },
    }
  );

  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims as Record<string, unknown> | undefined;
  const isAuthenticated = Boolean(claims?.sub);
  const appMeta = (claims?.app_metadata || {}) as Record<string, unknown>;
  const roleCode = appMeta.roleCode as RoleCode | undefined;
  const approvalStatus = appMeta.approvalStatus as string | undefined;
  const isBlockedPending =
    approvalStatus === "PENDING_APPROVAL" || approvalStatus === "REJECTED";

  const { pathname } = request.nextUrl;
  const isProtectedPage = PROTECTED_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  );

  if (isProtectedPage && (!isAuthenticated || isBlockedPending)) {
    const loginUrl = new URL("/login", request.url);
    if (isBlockedPending) {
      loginUrl.searchParams.set("pending", "1");
    } else {
      loginUrl.searchParams.set("next", pathname);
    }
    return NextResponse.redirect(loginUrl);
  }

  if (isProtectedPage && isAuthenticated && roleCode) {
    if (!canAccessPath(roleCode, pathname)) {
      return NextResponse.redirect(
        new URL(getRoleDashboardPath(roleCode), request.url)
      );
    }
  }

  if (pathname === "/login" && isAuthenticated && roleCode && !isBlockedPending) {
    return NextResponse.redirect(
      new URL(getRoleDashboardPath(roleCode), request.url)
    );
  }

  return supabaseResponse;
}
