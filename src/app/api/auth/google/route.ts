import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  getAppOrigin,
  isGoogleOAuthConfigured,
  OAUTH_STATE_COOKIE,
} from "@/lib/oauth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const origin = getAppOrigin(req);
  const nextPath = req.nextUrl.searchParams.get("next") || "/";
  const safeNext = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/";
  const platform =
    req.nextUrl.searchParams.get("platform") === "ios" ? "ios" : "web";

  if (!isGoogleOAuthConfigured()) {
    if (platform === "ios") {
      return NextResponse.redirect("thecinemontage://oauth?error=google_not_configured");
    }
    return NextResponse.redirect(
      `${origin}${safeNext}${safeNext.includes("?") ? "&" : "?"}oauth_error=google_not_configured`
    );
  }

  const state = crypto.randomBytes(24).toString("hex");
  const redirectUri = `${origin}/api/auth/google/callback`;

  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });

  const res = NextResponse.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
  );
  res.cookies.set(
    OAUTH_STATE_COOKIE,
    JSON.stringify({ state, next: safeNext, platform }),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.COOKIE_SECURE === "true",
      path: "/",
      maxAge: 600,
    }
  );
  return res;
}
