import { SignJWT, jwtVerify } from "jose";
import type { RoleCode } from "@prisma/client";

export const SESSION_COOKIE_NAME = "ems_session";

export interface SessionPayload {
  userId: string;
  username: string;
  email: string;
  fullName: string;
  roleCode: RoleCode;
  employeeId?: string | null;
  clientId?: string | null;
}

function getSecretKey(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET ||
    (process.env.NODE_ENV !== "production"
      ? "ems-local-development-fallback-secret-key-min-32-chars"
      : "");
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET environment variable must be at least 32 characters.");
  }
  return new TextEncoder().encode(secret);
}

export function getSessionTtlSeconds(): number {
  const hours = Number(process.env.SESSION_TTL_HOURS || "24");
  return (Number.isFinite(hours) && hours > 0 ? hours : 24) * 3600;
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  const ttlSeconds = getSessionTtlSeconds();
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(getSecretKey());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (!payload.userId || !payload.roleCode) {
      return null;
    }
    return {
      userId: String(payload.userId),
      username: String(payload.username),
      email: String(payload.email),
      fullName: String(payload.fullName),
      roleCode: payload.roleCode as RoleCode,
      employeeId: payload.employeeId ? String(payload.employeeId) : null,
      clientId: payload.clientId ? String(payload.clientId) : null,
    };
  } catch {
    return null;
  }
}

export function getRoleDashboardPath(roleCode: RoleCode): string {
  switch (roleCode) {
    case "SUPER_ADMIN":
    case "ADMIN":
      return "/admin";
    case "MANAGER":
      return "/manager";
    case "EMPLOYEE":
      return "/employee";
    case "TELEMARKETING":
      return "/telemarketing";
    case "CUSTOMER":
      return "/customer";
    default:
      return "/login";
  }
}
