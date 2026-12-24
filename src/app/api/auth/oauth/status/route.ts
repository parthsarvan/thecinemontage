import { NextResponse } from "next/server";
import {
  isAppleOAuthConfigured,
  isGoogleOAuthConfigured,
} from "@/lib/oauth";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    {
      google: isGoogleOAuthConfigured(),
      apple: isAppleOAuthConfigured(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
