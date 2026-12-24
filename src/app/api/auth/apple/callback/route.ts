import { NextRequest, NextResponse } from "next/server";
import {
  completeOAuthLogin,
  getAppOrigin,
  OAUTH_STATE_COOKIE,
  verifyAppleIdToken,
} from "@/lib/oauth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const origin = getAppOrigin(req);
  const rawCookie = req.cookies.get(OAUTH_STATE_COOKIE)?.value;

  let expectedState = "";
  let nextPath = "/";
  try {
    if (rawCookie) {
      const parsed = JSON.parse(rawCookie) as { state?: string; next?: string };
      expectedState = parsed.state || "";
      if (parsed.next && parsed.next.startsWith("/") && !parsed.next.startsWith("//")) {
        nextPath = parsed.next;
      }
    }
  } catch {
    // ignore
  }

  const fail = (reason: string) => {
    const res = NextResponse.redirect(
      `${origin}${nextPath}${nextPath.includes("?") ? "&" : "?"}oauth_error=${encodeURIComponent(reason)}`,
      303
    );
    res.cookies.delete(OAUTH_STATE_COOKIE);
    return res;
  };

  try {
    const formData = await req.formData();
    const idToken = String(formData.get("id_token") || "");
    const state = String(formData.get("state") || "");
    const userJson = String(formData.get("user") || "");

    if (!idToken || !state || !expectedState || state !== expectedState) {
      return fail("apple_state_mismatch");
    }

    let appleDisplayName: string | null = null;
    if (userJson) {
      try {
        const parsedUser = JSON.parse(userJson) as {
          name?: { firstName?: string; lastName?: string };
        };
        const full = [
          parsedUser.name?.firstName?.trim(),
          parsedUser.name?.lastName?.trim(),
        ]
          .filter(Boolean)
          .join(" ");
        if (full) appleDisplayName = full;
      } catch {
        // ignore
      }
    }

    const identity = await verifyAppleIdToken(idToken);
    await completeOAuthLogin({
      provider: "apple",
      sub: identity.sub,
      email: identity.email,
      name: appleDisplayName,
    });

    const res = NextResponse.redirect(`${origin}${nextPath}`, 303);
    res.cookies.delete(OAUTH_STATE_COOKIE);
    return res;
  } catch (err) {
    console.error("Apple Sign In callback error:", err);
    return fail("apple_auth_failed");
  }
}
