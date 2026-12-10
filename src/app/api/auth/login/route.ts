import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { verifyPassword } from "@/lib/auth/password";
import {
  SESSION_COOKIE_NAME,
  getRoleDashboardPath,
  getSessionTtlSeconds,
  signSessionToken,
} from "@/lib/auth/session";
import {
  checkLoginRateLimit,
  resetLoginRateLimit,
} from "@/lib/auth/rate-limit";
import { loginSchema } from "@/lib/validations";
import { logActivity } from "@/lib/utils/audit";

export async function POST(request: NextRequest) {
  try {
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "local";

    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid credentials payload" },
        { status: 400 }
      );
    }

    const { identifier, password, roleHint } = parsed.data;
    const rateKey = `${ip}:${identifier.toLowerCase()}`;
    const rate = checkLoginRateLimit(rateKey);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many login attempts. Try again in ${rate.retryAfterSeconds}s.`,
        },
        { status: 429 }
      );
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { username: identifier },
          { email: identifier.toLowerCase() },
        ],
      },
      include: {
        employee: { select: { id: true, status: true } },
        client: { select: { id: true, status: true } },
      },
    });

    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: "Invalid credentials or inactive account" },
        { status: 401 }
      );
    }

    if (roleHint) {
      const matchesAdmin =
        roleHint === "ADMIN" &&
        (user.roleCode === "ADMIN" || user.roleCode === "SUPER_ADMIN");
      if (!matchesAdmin && String(user.roleCode) !== roleHint) {
        return NextResponse.json(
          { error: "Selected role does not match your account role" },
          { status: 403 }
        );
      }
    }

    const validPassword = await verifyPassword(password, user.passwordHash);
    if (!validPassword) {
      return NextResponse.json(
        { error: "Invalid credentials" },
        { status: 401 }
      );
    }

    resetLoginRateLimit(rateKey);

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const token = await signSessionToken({
      userId: user.id,
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      roleCode: user.roleCode,
      employeeId: user.employee?.id ?? null,
      clientId: user.client?.id ?? null,
    });

    await logActivity({
      userId: user.id,
      action: "LOGIN",
      entityType: "User",
      entityId: user.id,
      ipAddress: ip,
    });

    const response = NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        fullName: user.fullName,
        roleCode: user.roleCode,
        employeeId: user.employee?.id ?? null,
        clientId: user.client?.id ?? null,
      },
      redirectTo: getRoleDashboardPath(user.roleCode),
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: getSessionTtlSeconds(),
    });

    return response;
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { error: "Authentication service error" },
      { status: 500 }
    );
  }
}
