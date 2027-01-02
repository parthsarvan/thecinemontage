import crypto from "crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { NextRequest } from "next/server";
import { prisma } from "./prisma";
import { createSessionToken, hashPassword, setSessionCookie } from "./auth";

const GOOGLE_JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs")
);
const APPLE_JWKS = createRemoteJWKSet(
  new URL("https://appleid.apple.com/auth/keys")
);

export const OAUTH_STATE_COOKIE = "tcm_oauth_state";

export function getAppOrigin(req: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured && configured.startsWith("http")) {
    return configured.replace(/\/$/, "");
  }
  const proto = req.headers.get("x-forwarded-proto") || "http";
  const host = req.headers.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

export function isAppleOAuthConfigured(): boolean {
  return Boolean(process.env.APPLE_CLIENT_ID?.trim());
}

export async function verifyGoogleIdToken(idToken: string) {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId) throw new Error("Google OAuth not configured");

  const { payload } = await jwtVerify(idToken, GOOGLE_JWKS, {
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: clientId,
  });

  const sub = typeof payload.sub === "string" ? payload.sub : null;
  const email =
    typeof payload.email === "string" ? payload.email.toLowerCase().trim() : null;
  const emailVerified = payload.email_verified === true;
  const name =
    typeof payload.name === "string" && payload.name.trim()
      ? payload.name.trim()
      : email?.split("@")[0] || "Cinema Member";

  if (!sub || !email || !emailVerified) {
    throw new Error("Google account email must be verified");
  }

  return { sub, email, name };
}

export async function verifyAppleIdToken(
  idToken: string,
  extraAudiences: string[] = []
) {
  const audiences = Array.from(
    new Set(
      [
        process.env.APPLE_CLIENT_ID?.trim(),
        "com.thecinemontage.ios",
        ...extraAudiences,
      ].filter((v): v is string => Boolean(v && v.length > 0))
    )
  );
  if (audiences.length === 0) throw new Error("Apple Sign In not configured");

  const { payload } = await jwtVerify(idToken, APPLE_JWKS, {
    issuer: "https://appleid.apple.com",
    audience: audiences,
  });

  const sub = typeof payload.sub === "string" ? payload.sub : null;
  const email =
    typeof payload.email === "string" ? payload.email.toLowerCase().trim() : null;

  if (!sub) {
    throw new Error("Invalid Apple identity token");
  }

  return { sub, email };
}

export async function completeOAuthLogin(params: {
  provider: "google" | "apple";
  sub: string;
  email: string | null;
  name?: string | null;
  setCookie?: boolean;
}) {
  // 1. Lookup by provider subject ID first
  let user =
    params.provider === "google"
      ? await prisma.user.findUnique({ where: { googleSub: params.sub } })
      : await prisma.user.findUnique({ where: { appleSub: params.sub } });

  // Auto-mark OAuth users as verified if not already marked
  if (user && !user.emailVerified) {
    user = await prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: true, emailVerifiedAt: new Date() },
    });
  }

  // 2. Link by verified email if an account already exists
  if (!user && params.email) {
    const existingByEmail = await prisma.user.findUnique({
      where: { email: params.email },
    });
    if (existingByEmail) {
      user = await prisma.user.update({
        where: { id: existingByEmail.id },
        data: {
          ...(params.provider === "google"
            ? { googleSub: params.sub }
            : { appleSub: params.sub }),
          emailVerified: true,
          emailVerifiedAt: existingByEmail.emailVerifiedAt ?? new Date(),
        },
      });
    }
  }

  // 3. Create brand-new member account if first time (Google & Apple auto-verified!)
  if (!user) {
    const fallbackEmail =
      params.email || `${params.provider}_${params.sub}@privaterelay.thecinemontage.local`;
    const displayName =
      params.name?.trim().slice(0, 60) ||
      (params.email ? params.email.split("@")[0].slice(0, 40) : "Cinema Member");
    const randomPasswordHash = await hashPassword(
      crypto.randomBytes(32).toString("hex")
    );

    user = await prisma.user.create({
      data: {
        email: fallbackEmail,
        name: displayName,
        passwordHash: randomPasswordHash,
        googleSub: params.provider === "google" ? params.sub : null,
        appleSub: params.provider === "apple" ? params.sub : null,
        role: "MEMBER",
        emailVerified: true,
        emailVerifiedAt: new Date(),
      },
    });
  }

  const token = await createSessionToken({
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  });
  if (params.setCookie !== false) {
    await setSessionCookie(token, user.role);
  }

  return { user, token };
}
