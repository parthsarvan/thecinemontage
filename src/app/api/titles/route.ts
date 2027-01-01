import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { PUBLIC_CARD_SELECT, toPublicCardTitle } from "@/lib/serializers";
import type { VerdictTier } from "@/lib/scoring";
import { findClosestTitleMatches, scoreTitleSearchMatch } from "@/lib/search";
import { sortUpcomingCriticsFirst } from "@/lib/feed";

export const dynamic = "force-dynamic";

const DAY_MS = 24 * 60 * 60 * 1000;

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const typeParam = searchParams.get("type");
    const upcomingParam = searchParams.get("upcoming");
    const includeUpcoming = searchParams.get("includeUpcoming") === "true";
    const windowParam = searchParams.get("window")?.toLowerCase();
    const sourceParam = searchParams.get("source")?.toLowerCase();
    const isCriticsSource = sourceParam === "critics";
    const q = searchParams.get("q")?.trim() ?? "";
    const tier = searchParams.get("tier")?.toLowerCase() as VerdictTier | undefined;
    const genre = searchParams.get("genre")?.trim().toLowerCase() ?? "";
    const limitParam = Number(searchParams.get("limit") ?? "0");
    const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(100, Math.floor(limitParam)) : 0;

    const where: Prisma.TitleWhereInput = {};
    if (typeParam === "MOVIE" || typeParam === "TV_SERIES") {
      where.type = typeParam;
    }
    if (upcomingParam === "true") {
      where.isUpcoming = true;
    } else if (!includeUpcoming) {
      // Exclude unreviewed upcoming titles by default for backwards compatibility with iOS v1.0
      where.isUpcoming = false;
    }

    if (upcomingParam !== "true" && (windowParam === "30d" || windowParam === "60d")) {
      const nowMs = Date.now();
      const days = windowParam === "30d" ? 30 : 60;
      where.releaseDate = {
        gte: new Date(nowMs - days * DAY_MS),
        lte: new Date(nowMs + 7 * DAY_MS),
      };
    }

    if (upcomingParam !== "true" && isCriticsSource) {
      where.isUpcoming = false;
      where.criticScore = { not: null };
    }

    if (upcomingParam !== "true" && tier) {
      where.isUpcoming = false;
      const scoreRange =
        tier === "premium"
          ? { gte: 4.0 }
          : tier === "theater"
            ? { gte: 3.5, lte: 3.7 }
            : tier === "flex"
              ? { gte: 3.0, lte: 3.3 }
              : tier === "home"
                ? { gte: 2.0, lte: 2.7 }
                : tier === "skip"
                  ? { lte: 1.7 }
                  : null;
      if (scoreRange) {
        if (isCriticsSource) {
          where.criticScore = scoreRange;
        } else {
          where.foundersCutScore = scoreRange;
        }
      }
    }

    const orderBy: Prisma.TitleOrderByWithRelationInput[] =
      upcomingParam === "true"
        ? [{ releaseDate: "asc" }, { notifyCount: "desc" }]
        : isCriticsSource
          ? [{ criticScore: "desc" }, { criticReviewCount: "desc" }, { releaseDate: "desc" }]
          : tier && tier !== "skip"
            ? [{ foundersCutScore: "desc" }, { releaseDate: "desc" }]
            : [{ releaseDate: "desc" }, { createdAt: "desc" }];

    const [titles, totalCount, upcomingCount] = await Promise.all([
      prisma.title.findMany({
        where,
        select: PUBLIC_CARD_SELECT,
        orderBy,
      }),
      prisma.title.count(),
      prisma.title.count({ where: { isUpcoming: true } }),
    ]);

    let publicTitles = titles.map((row) => toPublicCardTitle(row));
    if (upcomingParam === "true") {
      publicTitles.sort(sortUpcomingCriticsFirst);
    }
    let closestMatches: typeof publicTitles = [];

    if (genre) {
      publicTitles = publicTitles.filter((t) =>
        t.genres.some((g) => g.toLowerCase() === genre)
      );
    }

    if (q) {
      const scored = publicTitles
        .map((t) => ({ item: t, score: scoreTitleSearchMatch(t, q) }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score);

      if (scored.length > 0) {
        publicTitles = scored.map((entry) => entry.item);
      } else {
        closestMatches = findClosestTitleMatches(publicTitles, q, limit > 0 ? limit : 8);
        publicTitles = [];
      }
    }

    if (limit > 0) {
      publicTitles = publicTitles.slice(0, limit);
    }

    return NextResponse.json(
      { titles: publicTitles, closestMatches, totalCount, upcomingCount },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error) {
    console.error("GET /api/titles error:", error);
    return NextResponse.json(
      { error: "Failed to load catalog." },
      { status: 500 }
    );
  }
}
