import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const tab = req.nextUrl.searchParams.get("tab") === "following"
    ? "following"
    : "followers";

  if (!id || id.length > 64) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  const viewer = await getCurrentUser();
  const viewerFollowingSet = new Set<string>();
  if (viewer) {
    const vf = await prisma.userFollow.findMany({
      where: { followerId: viewer.userId },
      select: { followingId: true },
    });
    for (const r of vf) viewerFollowingSet.add(r.followingId);
  }

  if (tab === "followers") {
    const rows = await prisma.userFollow.findMany({
      where: { followingId: id },
      orderBy: { createdAt: "desc" },
      select: {
        createdAt: true,
        follower: {
          select: {
            id: true,
            name: true,
            emailVerified: true,
            isCritic: true,
            criticPublication: true,
            _count: { select: { reviews: true } },
          },
        },
      },
    });

    return NextResponse.json(
      {
        tab,
        users: rows.map((r) => ({
          id: r.follower.id,
          name: r.follower.name,
          emailVerified: r.follower.emailVerified,
          isCritic: r.follower.isCritic,
          criticPublication: r.follower.criticPublication,
          reviewCount: r.follower._count.reviews,
          since: r.createdAt.toISOString(),
          isFollowing: viewerFollowingSet.has(r.follower.id),
          isSelf: viewer?.userId === r.follower.id,
        })),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const rows = await prisma.userFollow.findMany({
    where: { followerId: id },
    orderBy: { createdAt: "desc" },
    select: {
      createdAt: true,
      following: {
        select: {
          id: true,
          name: true,
          emailVerified: true,
          isCritic: true,
          criticPublication: true,
          _count: { select: { reviews: true } },
        },
      },
    },
  });

  return NextResponse.json(
    {
      tab,
      users: rows.map((r) => ({
        id: r.following.id,
        name: r.following.name,
        emailVerified: r.following.emailVerified,
        isCritic: r.following.isCritic,
        criticPublication: r.following.criticPublication,
        reviewCount: r.following._count.reviews,
        since: r.createdAt.toISOString(),
        isFollowing: viewerFollowingSet.has(r.following.id),
        isSelf: viewer?.userId === r.following.id,
      })),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
