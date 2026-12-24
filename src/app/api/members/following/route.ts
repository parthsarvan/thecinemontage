import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { followingIds: [] },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const rows = await prisma.userFollow.findMany({
    where: { followerId: user.userId },
    select: { followingId: true },
  });

  return NextResponse.json(
    { followingIds: rows.map((r) => r.followingId) },
    { headers: { "Cache-Control": "no-store" } }
  );
}
