import { NextRequest, NextResponse } from "next/server";
import {
  completeOAuthLogin,
  getAppOrigin,
  OAUTH_STATE_COOKIE,
  verifyGoogleIdToken,
} from "@/lib/oauth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const origin = getAppOrigin(req);
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const rawCookie = req.cookies.get(OAUTH_STATE_COOKIE)?.value;

  let expectedState = "";
  let nextPath = "/";
  let platform: "web" | "ios" = "web";
  try {
    if (rawCookie) {
      const parsed = JSON.parse(rawCookie) as {
        state?: string;
        next?: string;
        platform?: string;
      };
      expectedState = parsed.state || "";
      if (parsed.next && parsed.next.startsWith("/") && !parsed.next.startsWith("//")) {
        nextPath = parsed.next;
      }
      if (parsed.platform === "ios") {
        platform = "ios";
      }
    }
  } catch {
    // ignore malformed cookie
  }

  const fail = (reason: string) => {
    const target =
      platform === "ios"
        ? `thecinemontage://oauth?error=${encodeURIComponent(reason)}`
        : `${origin}${nextPath}${nextPath.includes("?") ? "&" : "?"}oauth_error=${encodeURIComponent(reason)}`;
    const res = NextResponse.redirect(target);
    res.cookies.delete(OAUTH_STATE_COOKIE);
    return res;
  };

  if (!code || !state || !expectedState || state !== expectedState) {
    return fail("google_state_mismatch");
  }

  try {
    const redirectUri = `${origin}/api/auth/google/callback`;
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
        client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      return fail("google_token_exchange_failed");
    }

    const tokens = (await tokenRes.json()) as { id_token?: string };
    if (!tokens.id_token) {
      return fail("google_missing_id_token");
    }

    const identity = await verifyGoogleIdToken(tokens.id_token);
    const { token } = await completeOAuthLogin({
      provider: "google",
      sub: identity.sub,
      email: identity.email,
      name: identity.name,
      setCookie: platform !== "ios",
    });

    const redirectTarget =
      platform === "ios"
        ? `thecinemontage://oauth?token=${encodeURIComponent(token)}`
        : `${origin}${nextPath}`;
    const res = NextResponse.redirect(redirectTarget);
    res.cookies.delete(OAUTH_STATE_COOKIE);
    return res;
  } catch (err) {
    console.error("Google OAuth callback error:", err);
    return fail("google_auth_failed");
  }
}
