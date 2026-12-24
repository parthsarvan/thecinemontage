import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json(
      { error: "Sign in to follow reviewers." },
      { status: 401 }
    );
  }

  const { id: targetId } = await context.params;
  if (!targetId || targetId === currentUser.userId) {
    return NextResponse.json(
      { error: "Cannot follow yourself." },
      { status: 400 }
    );
  }

  const targetUser = await prisma.user.findUnique({
    where: { id: targetId },
    select: { id: true },
  });
  if (!targetUser) {
    return NextResponse.json({ error: "Member not found." }, { status: 404 });
  }

  // Respect blocks in either direction
  const blockExists = await prisma.userBlock.findFirst({
    where: {
      OR: [
        { blockerId: currentUser.userId, blockedId: targetId },
        { blockerId: targetId, blockedId: currentUser.userId },
      ],
    },
    select: { id: true },
  });
  if (blockExists) {
    return NextResponse.json(
      { error: "Unable to follow this member." },
      { status: 403 }
    );
  }

  const existing = await prisma.userFollow.findUnique({
    where: {
      followerId_followingId: {
        followerId: currentUser.userId,
        followingId: targetId,
      },
    },
  });

  let following = false;
  if (existing) {
    await prisma.userFollow.delete({ where: { id: existing.id } });
    following = false;
  } else {
    await prisma.userFollow.create({
      data: {
        followerId: currentUser.userId,
        followingId: targetId,
      },
    });
    following = true;
  }

  const followerCount = await prisma.userFollow.count({
    where: { followingId: targetId },
  });

  return NextResponse.json(
    { following, followerCount },
    { headers: { "Cache-Control": "no-store" } }
  );
}
