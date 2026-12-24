import { NextResponse } from "next/server";
import { loadPublicMemberProfile } from "@/lib/memberProfile";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const member = await loadPublicMemberProfile(id);
  if (!member) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  return NextResponse.json(
    { member },
    { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
  );
}
