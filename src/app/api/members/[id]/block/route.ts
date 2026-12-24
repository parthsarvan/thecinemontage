import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Block a user: creates UserBlock & severs follows in both directions. */
export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: targetId } = await context.params;
  if (!targetId || targetId === user.userId) {
    return NextResponse.json(
      { error: "Cannot block yourself." },
      { status: 400 }
    );
  }

  const target = await prisma.user.findUnique({
    where: { id: targetId },
    select: { id: true },
  });
  if (!target) {
    return NextResponse.json({ error: "Member not found." }, { status: 404 });
  }

  await prisma.$transaction([
    prisma.userBlock.upsert({
      where: {
        blockerId_blockedId: {
          blockerId: user.userId,
          blockedId: targetId,
        },
      },
      update: {},
      create: {
        blockerId: user.userId,
        blockedId: targetId,
      },
    }),
    // Remove follows in both directions
    prisma.userFollow.deleteMany({
      where: {
        OR: [
          { followerId: user.userId, followingId: targetId },
          { followerId: targetId, followingId: user.userId },
        ],
      },
    }),
  ]);

  return NextResponse.json(
    { blocked: true },
    { headers: { "Cache-Control": "no-store" } }
  );
}

/** Unblock a previously blocked user. */
export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: targetId } = await context.params;
  if (!targetId) {
    return NextResponse.json({ error: "Target required." }, { status: 400 });
  }

  await prisma.userBlock.deleteMany({
    where: {
      blockerId: user.userId,
      blockedId: targetId,
    },
  });

  return NextResponse.json(
    { blocked: false },
    { headers: { "Cache-Control": "no-store" } }
  );
}
