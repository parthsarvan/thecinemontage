import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Remove someone from the signed-in user's Followers list (without hard-blocking). */
export async function DELETE(
  _req: Request,
  context: { params: Promise<{ followerId: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { followerId } = await context.params;
  if (!followerId) {
    return NextResponse.json({ error: "followerId required" }, { status: 400 });
  }

  await prisma.userFollow.deleteMany({
    where: {
      followerId,
      followingId: user.userId,
    },
  });

  const followerCount = await prisma.userFollow.count({
    where: { followingId: user.userId },
  });

  return NextResponse.json(
    { removed: true, followerCount },
    { headers: { "Cache-Control": "no-store" } }
  );
}
