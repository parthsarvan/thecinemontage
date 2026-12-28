import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { PUBLIC_CARD_SELECT, toPublicCardTitle } from "@/lib/serializers";
import type { VerdictTier } from "@/lib/scoring";

export const dynamic = "force-dynamic";

const DAY_MS = 24 * 60 * 60 * 1000;

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const typeParam = searchParams.get("type");
    const upcomingParam = searchParams.get("upcoming");
    const includeUpcoming = searchParams.get("includeUpcoming") === "true";
    const windowParam = searchParams.get("window")?.toLowerCase();
    const q = searchParams.get("q")?.trim().toLowerCase() ?? "";
    const tier = searchParams.get("tier")?.toLowerCase() as VerdictTier | undefined;
    const genre = searchParams.get("genre")?.trim().toLowerCase() ?? "";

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

    if (upcomingParam !== "true" && tier) {
      where.isUpcoming = false;
      switch (tier) {
        case "premium":
          where.foundersCutScore = { gte: 4.0 };
          break;
        case "theater":
          where.foundersCutScore = { gte: 3.5, lte: 3.7 };
          break;
        case "flex":
          where.foundersCutScore = { gte: 3.0, lte: 3.3 };
          break;
        case "home":
          where.foundersCutScore = { gte: 2.0, lte: 2.7 };
          break;
        case "skip":
          where.foundersCutScore = { lte: 1.7 };
          break;
      }
    }

    const orderBy: Prisma.TitleOrderByWithRelationInput[] =
      upcomingParam === "true"
        ? [{ releaseDate: "asc" }, { notifyCount: "desc" }]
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

    if (q) {
      publicTitles = publicTitles.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.intro.toLowerCase().includes(q) ||
          t.language.toLowerCase().includes(q) ||
          t.genres.some((g) => g.toLowerCase().includes(q)) ||
          t.castMembers.some((c) => c.toLowerCase().includes(q))
      );
    }

    if (genre) {
      publicTitles = publicTitles.filter((t) =>
        t.genres.some((g) => g.toLowerCase() === genre)
      );
    }

    return NextResponse.json(
      { titles: publicTitles, totalCount, upcomingCount },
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
