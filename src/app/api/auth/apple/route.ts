import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  getAppOrigin,
  isAppleOAuthConfigured,
  OAUTH_STATE_COOKIE,
} from "@/lib/oauth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const origin = getAppOrigin(req);
  const nextPath = req.nextUrl.searchParams.get("next") || "/";
  const safeNext = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/";

  if (!isAppleOAuthConfigured()) {
    return NextResponse.redirect(
      `${origin}${safeNext}${safeNext.includes("?") ? "&" : "?"}oauth_error=apple_not_configured`
    );
  }

  const state = crypto.randomBytes(24).toString("hex");
  const redirectUri = `${origin}/api/auth/apple/callback`;

  const params = new URLSearchParams({
    client_id: process.env.APPLE_CLIENT_ID!.trim(),
    redirect_uri: redirectUri,
    response_type: "code id_token",
    response_mode: "form_post",
    scope: "name email",
    state,
  });

  const res = NextResponse.redirect(
    `https://appleid.apple.com/auth/authorize?${params.toString()}`
  );
  // Apple form_post comes cross-site, so SameSite=None when HTTPS (Lax on local HTTP)
  res.cookies.set(
    OAUTH_STATE_COOKIE,
    JSON.stringify({ state, next: safeNext }),
    {
      httpOnly: true,
      sameSite: process.env.COOKIE_SECURE === "true" ? "none" : "lax",
      secure: process.env.COOKIE_SECURE === "true",
      path: "/",
      maxAge: 600,
    }
  );
  return res;
}
