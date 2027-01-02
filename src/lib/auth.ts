import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";
import { prisma } from "./prisma";

export const SESSION_COOKIE_NAME = "tcm_session";

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret && secret.length >= 24) {
    return new TextEncoder().encode(secret);
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "JWT_SECRET environment variable must be set (min 24 chars) in production."
    );
  }
  return new TextEncoder().encode(
    "thecinemontage-local-dev-secret-change-in-prod-2026"
  );
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function hashPasswordResetCode(userId: string, code: string): string {
  return crypto
    .createHash("sha256")
    .update(`${userId}:${code}:tcm-password-reset`)
    .digest("hex");
}

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  avatarUrl?: string | null;
  role: "MEMBER" | "ADMIN";
  emailVerified?: boolean;
  isCritic?: boolean;
  criticPublication?: string | null;
}

export async function createSessionToken(payload: SessionPayload): Promise<string> {
  // Shorter 24h session window for ADMIN accounts; 14d for standard members
  const ttl = payload.role === "ADMIN" ? "24h" : "14d";
  return new SignJWT({
    email: payload.email,
    name: payload.name,
    role: payload.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime(ttl)
    .sign(getJwtSecret());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (!payload.sub || typeof payload.email !== "string") return null;
    return {
      userId: payload.sub,
      email: payload.email,
      name: typeof payload.name === "string" ? payload.name : "Member",
      role: payload.role === "ADMIN" ? "ADMIN" : "MEMBER",
    };
  } catch {
    return null;
  }
}

export async function getCurrentUser(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  let token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  // Also support Authorization: Bearer <token> for future native iOS client
  if (!token) {
    const headerStore = await headers();
    const authHeader = headerStore.get("authorization");
    if (authHeader?.toLowerCase().startsWith("bearer ")) {
      token = authHeader.slice(7).trim();
    }
  }

  if (!token) return null;

  const session = await verifySessionToken(token);
  if (!session) return null;

  // Verify user still exists and reflect latest role/name/verification/critic status
  const dbUser = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      email: true,
      name: true,
      avatarUrl: true,
      role: true,
      emailVerified: true,
      isCritic: true,
      criticPublication: true,
    },
  });
  if (!dbUser) return null;

  return {
    userId: dbUser.id,
    email: dbUser.email,
    name: dbUser.name,
    avatarUrl: dbUser.avatarUrl ?? null,
    role: dbUser.role,
    emailVerified: dbUser.emailVerified,
    isCritic: dbUser.isCritic,
    criticPublication: dbUser.criticPublication,
  };
}

export async function setSessionCookie(
  token: string,
  role: "MEMBER" | "ADMIN" = "MEMBER"
) {
  const cookieStore = await cookies();
  const isSecure =
    process.env.COOKIE_SECURE === "true" ||
    (process.env.NODE_ENV === "production" &&
      process.env.COOKIE_SECURE !== "false");
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecure,
    path: "/",
    maxAge: role === "ADMIN" ? 60 * 60 * 24 : 60 * 60 * 24 * 14,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}
