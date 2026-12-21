import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { toPublicTitle } from "@/lib/serializers";
import { getVerdict, type MediaType, type VerdictTier } from "@/lib/scoring";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const typeParam = searchParams.get("type");
    const q = searchParams.get("q")?.trim().toLowerCase() ?? "";
    const tier = searchParams.get("tier") as VerdictTier | null;
    const genre = searchParams.get("genre")?.trim().toLowerCase() ?? "";

    const where: Record<string, unknown> = {};
    if (typeParam === "MOVIE" || typeParam === "TV_SERIES") {
      where.type = typeParam;
    }

    const titles = await prisma.title.findMany({
      where,
      orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
    });

    let publicTitles = titles.map(toPublicTitle);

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
        (t) => getVerdict(t.foundersCutScore, t.type as MediaType).tier === tier
      );
    }

    return NextResponse.json({ titles: publicTitles });
  } catch (error) {
    console.error("GET /api/titles error:", error);
    return NextResponse.json(
      { error: "Failed to load catalog." },
      { status: 500 }
    );
  }
}
