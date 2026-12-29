import { NextResponse } from "next/server";

export const dynamic = "force-static";

const ATPROTO_DID = "did:plc:3wpjg4u6umslqfs7ysc2bbqz";

export async function GET() {
  return new NextResponse(ATPROTO_DID, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
