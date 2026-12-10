import { NextResponse, type NextRequest } from "next/server";
import {
  SESSION_COOKIE_NAME,
  verifySessionToken,
  getRoleDashboardPath,
} from "@/lib/auth/session";
import { canAccessPath } from "@/lib/permissions/rbac";

const PROTECTED_PREFIXES = [
  "/admin",
  "/manager",
  "/employee",
  "/telemarketing",
  "/customer",
];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token) : null;

  const isProtectedPage = PROTECTED_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  );

  if (isProtectedPage) {
    if (!session) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }

    if (!canAccessPath(session.roleCode, pathname)) {
      return NextResponse.redirect(
        new URL(getRoleDashboardPath(session.roleCode), request.url)
      );
    }
  }

  if (pathname === "/login" && session) {
    return NextResponse.redirect(
      new URL(getRoleDashboardPath(session.roleCode), request.url)
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/login",
    "/admin/:path*",
    "/manager/:path*",
    "/employee/:path*",
    "/telemarketing/:path*",
    "/customer/:path*",
  ],
};
