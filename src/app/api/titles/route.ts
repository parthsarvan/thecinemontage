import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { PUBLIC_CARD_SELECT, toPublicCardTitle } from "@/lib/serializers";
import { getVerdict, type MediaType, type VerdictTier } from "@/lib/scoring";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const typeParam = searchParams.get("type");
    const upcomingParam = searchParams.get("upcoming");
    const includeUpcoming = searchParams.get("includeUpcoming") === "true";
    const q = searchParams.get("q")?.trim().toLowerCase() ?? "";
    const tier = searchParams.get("tier") as VerdictTier | null;
    const genre = searchParams.get("genre")?.trim().toLowerCase() ?? "";

    const where: Record<string, unknown> = {};
    if (typeParam === "MOVIE" || typeParam === "TV_SERIES") {
      where.type = typeParam;
    }
    if (upcomingParam === "true") {
      where.isUpcoming = true;
    } else if (!includeUpcoming) {
      // Exclude unreviewed upcoming titles by default for backwards compatibility with iOS v1.0
      where.isUpcoming = false;
    }

    const titles = await prisma.title.findMany({
      where,
      select: PUBLIC_CARD_SELECT,
      orderBy:
        upcomingParam === "true"
          ? [{ releaseDate: "asc" }, { notifyCount: "desc" }]
          : [{ isFeatured: "desc" }, { createdAt: "desc" }],
    });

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

    if (tier) {
      publicTitles = publicTitles.filter(
        (t) =>
          !t.isUpcoming &&
          getVerdict(t.foundersCutScore, t.type as MediaType).tier === tier
      );
    }

    return NextResponse.json(
      { titles: publicTitles },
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
