import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { logActivity } from "@/lib/utils/audit";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");
  const nextParam = searchParams.get("next") || "/";
  const safeNext = nextParam.startsWith("/") ? nextParam : "/";

  const supabase = await createSupabaseServerClient();
  let verifiedAuthUser: { id: string; email?: string } | null = null;

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      verifiedAuthUser = { id: data.user.id, email: data.user.email };
    }
  } else if (tokenHash && type) {
    const { data, error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });
    if (!error && data.user) {
      verifiedAuthUser = { id: data.user.id, email: data.user.email };
    }
  }

  if (!verifiedAuthUser) {
    return NextResponse.redirect(
      new URL("/login?error=invalid_or_expired_link", request.url)
    );
  }

  const dbUser = await prisma.user.findFirst({
    where: {
      OR: [
        { authUserId: verifiedAuthUser.id },
        ...(verifiedAuthUser.email
          ? [{ email: verifiedAuthUser.email.toLowerCase() }]
          : []),
      ],
    },
    include: {
      employee: { select: { id: true, status: true } },
    },
  });

  if (dbUser) {
    await prisma.user.update({
      where: { id: dbUser.id },
      data: {
        authUserId: verifiedAuthUser.id,
        emailVerifiedAt: new Date(),
      },
    });

    await logActivity({
      userId: dbUser.id,
      action: "EMAIL_VERIFIED",
      entityType: "User",
      entityId: dbUser.id,
    });

    // If pending approval or inactive, ensure user cannot retain a dashboard session
    if (
      !dbUser.isActive ||
      dbUser.employee?.status === "PENDING_APPROVAL" ||
      dbUser.employee?.status === "REJECTED"
    ) {
      await supabase.auth.signOut();
      return NextResponse.redirect(
        new URL("/login?verified=pending_approval", request.url)
      );
    }
  }

  return NextResponse.redirect(new URL(safeNext, request.url));
}
