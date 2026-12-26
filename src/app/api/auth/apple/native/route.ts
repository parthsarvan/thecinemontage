import { NextRequest, NextResponse } from "next/server";
import { completeOAuthLogin, verifyAppleIdToken } from "@/lib/oauth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      identityToken?: string;
      name?: string | null;
    };
    const identityToken = String(body.identityToken ?? "").trim();
    if (!identityToken) {
      return NextResponse.json(
        { error: "Apple identity token is required." },
        { status: 400 }
      );
    }

    const identity = await verifyAppleIdToken(identityToken, [
      "com.thecinemontage.ios",
    ]);

    const { user, token } = await completeOAuthLogin({
      provider: "apple",
      sub: identity.sub,
      email: identity.email,
      name: body.name?.trim() || null,
      setCookie: false,
    });

    return NextResponse.json(
      {
        token,
        user: {
          userId: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          emailVerified: user.emailVerified,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("POST /api/auth/apple/native error:", err);
    return NextResponse.json(
      { error: "Could not verify Sign in with Apple." },
      { status: 401 }
    );
  }
}
