import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { toPublicTitle, toRoomReviewDTO } from "@/lib/serializers";
import { findSimilarTitles } from "@/lib/feed";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const title = await prisma.title.findUnique({
      where: { slug },
      include: {
        reviews: {
          orderBy: { updatedAt: "desc" },
          include: { user: { select: { name: true } } },
        },
      },
    });

    if (!title) {
      return NextResponse.json({ error: "Title not found." }, { status: 404 });
    }

    const user = await getCurrentUser();
    const reviews = title.reviews.map(toRoomReviewDTO);
    const myReview = user
      ? reviews.find((r) => r.userId === user.userId) ?? null
      : null;

    const publicTitle = toPublicTitle(title);
    const allDbTitles = await prisma.title.findMany({
      where: { id: { not: title.id } },
    });
    const similarTitles = findSimilarTitles(
      publicTitle,
      allDbTitles.map(toPublicTitle),
      10
    );

    let inWatchlist = false;
    if (user) {
      const wl = await prisma.watchlistItem.findUnique({
        where: { userId_titleId: { userId: user.userId, titleId: title.id } },
        select: { id: true },
      });
      inWatchlist = Boolean(wl);
    }

    return NextResponse.json({
      title: publicTitle,
      reviews,
      myReview,
      similarTitles,
      inWatchlist,
    });
  } catch (error) {
    console.error("GET /api/titles/[slug] error:", error);
    return NextResponse.json(
      { error: "Failed to load title details." },
      { status: 500 }
    );
  }
}
