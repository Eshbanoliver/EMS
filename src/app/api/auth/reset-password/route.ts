import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { checkLoginRateLimit } from "@/lib/auth/rate-limit";
import { hashPassword } from "@/lib/auth/password";
import { logActivity } from "@/lib/utils/audit";

const requestResetSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
});

const updatePasswordSchema = z.object({
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export async function POST(request: NextRequest) {
  try {
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const body = await request.json();
    const parsed = requestResetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid email" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase().trim();
    const rate = checkLoginRateLimit(`reset:${ip}:${email}`);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many password reset requests. Try again in ${rate.retryAfterSeconds}s.`,
        },
        { status: 429 }
      );
    }

    const origin =
      process.env.NEXT_PUBLIC_APP_URL ||
      request.nextUrl.origin ||
      "http://localhost:3000";

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${origin}/auth/confirm?next=/login?reset=ready`,
    });

    if (error) {
      console.error("Password reset email error:", error.message);
    }

    return NextResponse.json({
      success: true,
      message:
        "If an account exists for that email, a password reset link has been sent.",
    });
  } catch (error) {
    console.error("Reset password POST error:", error);
    return NextResponse.json(
      { error: "Unable to process password reset request" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = updatePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid password" },
        { status: 400 }
      );
    }

    const supabase = await createSupabaseServerClient();
    const {
      data: { user: authUser },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !authUser) {
      return NextResponse.json(
        { error: "Active recovery or login session required" },
        { status: 401 }
      );
    }

    const { error: updateErr } = await supabase.auth.updateUser({
      password: parsed.data.password,
    });

    if (updateErr) {
      return NextResponse.json(
        { error: updateErr.message || "Failed to update password" },
        { status: 400 }
      );
    }

    const emsUser = await prisma.user.findFirst({
      where: {
        OR: [
          { authUserId: authUser.id },
          ...(authUser.email ? [{ email: authUser.email.toLowerCase() }] : []),
        ],
      },
      select: { id: true },
    });

    if (emsUser) {
      const passwordHash = await hashPassword(parsed.data.password);
      await prisma.user.update({
        where: { id: emsUser.id },
        data: { passwordHash, authUserId: authUser.id },
      });
      await logActivity({
        userId: emsUser.id,
        action: "PASSWORD_RESET",
        entityType: "User",
        entityId: emsUser.id,
      });
    }

    return NextResponse.json({
      success: true,
      message: "Password updated successfully. You may now sign in.",
    });
  } catch (error) {
    console.error("Reset password PATCH error:", error);
    return NextResponse.json(
      { error: "Failed to update password" },
      { status: 500 }
    );
  }
}
