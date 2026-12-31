import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  PUBLIC_CARD_SELECT,
  toPublicCardTitle,
  toPublicTitle,
  toRoomReviewDTO,
} from "@/lib/serializers";
import { findSimilarTitles } from "@/lib/feed";
import { isNativeIosAppUserAgent, recordTrafficHits } from "@/lib/analytics";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const ua = request.headers.get("user-agent");
    if (isNativeIosAppUserAgent(ua)) {
      const cfCountry = (request.headers.get("cf-ipcountry") || "").trim().toUpperCase();
      const entries = [
        { kind: "TOTAL", key: "all" },
        { kind: "PAGE", key: "/title/[slug]" },
        { kind: "TITLE", key: slug },
        { kind: "DEVICE", key: "iOS App" },
      ];
      if (/^[A-Z]{2}$/.test(cfCountry) && cfCountry !== "XX" && cfCountry !== "T1") {
        entries.push({ kind: "COUNTRY", key: cfCountry });
      }
      void recordTrafficHits(entries).catch(() => {});
    }
    const title = await prisma.title.findUnique({
      where: { slug },
      include: {
        reviews: {
          orderBy: { updatedAt: "desc" },
          include: {
            user: {
              select: {
                name: true,
                avatarUrl: true,
                emailVerified: true,
                isCritic: true,
                criticPublication: true,
              },
            },
          },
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
      where: { id: { not: title.id }, isUpcoming: false },
      select: PUBLIC_CARD_SELECT,
    });
    const similarTitles = findSimilarTitles(
      publicTitle,
      allDbTitles.map((row) => toPublicCardTitle(row)),
      10
    );

    let inWatchlist = false;
    let isNotifying = false;
    if (user) {
      const [wl, interest] = await Promise.all([
        prisma.watchlistItem.findUnique({
          where: { userId_titleId: { userId: user.userId, titleId: title.id } },
          select: { id: true },
        }),
        prisma.upcomingInterest.findUnique({
          where: { userId_titleId: { userId: user.userId, titleId: title.id } },
          select: { id: true },
        }),
      ]);
      inWatchlist = Boolean(wl);
      isNotifying = Boolean(interest);
    }

    return NextResponse.json(
      {
        title: publicTitle,
        reviews,
        myReview,
        similarTitles,
        inWatchlist,
        isNotifying,
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error) {
    console.error("GET /api/titles/[slug] error:", error);
    return NextResponse.json(
      { error: "Failed to load title details." },
      { status: 500 }
    );
  }
}
