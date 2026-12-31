import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { toPublicTitle } from "@/lib/serializers";

export const dynamic = "force-dynamic";

const SOUTH_INDIAN_LANGS = new Set([
  "tamil",
  "telugu",
  "malayalam",
  "kannada",
]);
const EAST_ASIAN_LANGS = new Set(["korean", "japanese"]);

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const platform = (sp.get("platform") || "ALL").trim().toLowerCase();
  const mediaType = (sp.get("type") || "ALL").trim().toUpperCase();
  const languageGroup = (sp.get("lang") || "ALL").trim().toLowerCase();
  const genre = (sp.get("genre") || "ALL").trim().toLowerCase();
  const minScore = Number(sp.get("minScore") || "3");

  const where: Record<string, unknown> = {
    isUpcoming: false,
    hasFoundersCut: true,
    foundersCutScore: { gte: Number.isNaN(minScore) ? 3 : minScore },
  };
  if (mediaType === "MOVIE" || mediaType === "TV_SERIES") {
    where.type = mediaType;
  }

  const rows = await prisma.title.findMany({
    where,
    orderBy: [{ foundersCutScore: "desc" }, { releaseDate: "desc" }],
    take: 250,
  });

  const filtered = rows.map(toPublicTitle).filter((item) => {
    // Platform filter
    if (platform !== "all") {
      const providers = item.watchProviders ?? [];
      const matchesPlatform = providers.some((p) => {
        const name = p.name.toLowerCase();
        if (platform === "theater") return p.type === "THEATER" || name.includes("theater");
        if (platform === "netflix") return name.includes("netflix");
        if (platform === "prime") return name.includes("prime") || name.includes("amazon");
        if (platform === "apple") return name.includes("apple");
        if (platform === "disney") return name.includes("disney") || name.includes("hotstar");
        if (platform === "max") return name === "max" || name.includes("hbo");
        return name.includes(platform);
      });
      if (!matchesPlatform) return false;
    }

    // Language group filter
    if (languageGroup !== "all") {
      const lang = item.language.toLowerCase();
      if (languageGroup === "english" && lang !== "english") return false;
      if (languageGroup === "hindi" && lang !== "hindi") return false;
      if (languageGroup === "south" && !SOUTH_INDIAN_LANGS.has(lang)) return false;
      if (languageGroup === "asian" && !EAST_ASIAN_LANGS.has(lang)) return false;
    }

    // Genre filter
    if (genre !== "all") {
      const matchesGenre = item.genres.some((g) =>
        g.toLowerCase().includes(genre)
      );
      if (!matchesGenre) return false;
    }

    return true;
  });

  return NextResponse.json(
    {
      totalMatches: filtered.length,
      picks: filtered.slice(0, 24),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
