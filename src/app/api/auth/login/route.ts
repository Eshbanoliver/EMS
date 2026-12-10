import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { getRoleDashboardPath } from "@/lib/auth/session";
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

    const trimmedIdentifier = identifier.trim();
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { username: trimmedIdentifier },
          { email: trimmedIdentifier.toLowerCase() },
          {
            employee: {
              employeeCode: {
                equals: trimmedIdentifier,
                mode: "insensitive",
              },
            },
          },
        ],
      },
      include: {
        employee: { select: { id: true, employeeCode: true, status: true } },
        client: { select: { id: true } },
      },
    });

    const loginEmail =
      user?.email || (trimmedIdentifier.includes("@") ? trimmedIdentifier.toLowerCase() : null);
    if (!loginEmail) {
      return NextResponse.json(
        { error: "Invalid credentials" },
        { status: 401 }
      );
    }

    if (user?.employee?.status === "PENDING_APPROVAL") {
      return NextResponse.json(
        {
          error: "Your account is pending Super Admin approval.",
          pendingApproval: true,
        },
        { status: 403 }
      );
    }

    if (user?.employee?.status === "REJECTED") {
      return NextResponse.json(
        { error: "Your employee registration was declined. Contact HR/Admin." },
        { status: 403 }
      );
    }

    if (user && !user.isActive) {
      return NextResponse.json(
        { error: "Account is inactive. Contact administrator." },
        { status: 401 }
      );
    }

    if (user && roleHint) {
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

    const supabase = await createSupabaseServerClient();
    const { data: authData, error: authError } =
      await supabase.auth.signInWithPassword({
        email: loginEmail,
        password,
      });

    if (authError || !authData.user) {
      const msg = authError?.message || "Invalid credentials";
      const isEmailNotConfirmed = msg.toLowerCase().includes("confirm");
      return NextResponse.json(
        {
          error: isEmailNotConfirmed
            ? "Please verify your email address before signing in."
            : msg,
          ...(isEmailNotConfirmed ? { needsVerification: true, email: loginEmail } : {}),
        },
        { status: isEmailNotConfirmed ? 403 : 401 }
      );
    }

    resetLoginRateLimit(rateKey);

    if (!user) {
      await supabase.auth.signOut();
      return NextResponse.json(
        { error: "User account is not provisioned in EMS directory." },
        { status: 403 }
      );
    }

    const isEmailVerified = Boolean(
      authData.user.email_confirmed_at || user.emailVerifiedAt
    );
    if (!isEmailVerified) {
      await supabase.auth.signOut();
      return NextResponse.json(
        {
          error: "Please verify your email address before signing in.",
          needsVerification: true,
          email: user.email,
        },
        { status: 403 }
      );
    }

    // Link authUserId & sync authoritative app_metadata on Supabase Auth
    const supabaseAdmin = getSupabaseAdminClient();
    await supabaseAdmin.auth.admin.updateUserById(authData.user.id, {
      app_metadata: {
        roleCode: user.roleCode,
        approvalStatus: user.employee?.status || "ACTIVE",
        emsUserId: user.id,
        employeeId: user.employee?.id ?? null,
        clientId: user.client?.id ?? null,
      },
    });

    await prisma.user.update({
      where: { id: user.id },
      data: {
        authUserId: authData.user.id,
        lastLoginAt: new Date(),
        ...(authData.user.email_confirmed_at && !user.emailVerifiedAt
          ? { emailVerifiedAt: new Date(authData.user.email_confirmed_at) }
          : {}),
      },
    });

    await logActivity({
      userId: user.id,
      action: "LOGIN",
      entityType: "User",
      entityId: user.id,
      ipAddress: ip,
    });

    return NextResponse.json({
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
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { error: "Authentication service error" },
      { status: 500 }
    );
  }
}
