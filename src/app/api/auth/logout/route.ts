import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/server";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { logActivity } from "@/lib/utils/audit";

export async function POST() {
  const session = await getSession();
  if (session) {
    await logActivity({
      userId: session.userId,
      action: "LOGOUT",
      entityType: "User",
      entityId: session.userId,
    });
  }

  const response = NextResponse.json({ success: true });
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
