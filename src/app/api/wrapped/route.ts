import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getVerdict, isCatalogClassicMovie, type MediaType } from "@/lib/scoring";

export const dynamic = "force-dynamic";

function parseRuntimeMinutes(runtime: string | null, type: MediaType): number {
  if (!runtime) return type === "TV_SERIES" ? 360 : 125;
  const hMatch = runtime.match(/(\d+)\s*h/i);
  const mMatch = runtime.match(/(\d+)\s*m/i);
  if (hMatch || mMatch) {
    return (hMatch ? Number(hMatch[1]) * 60 : 0) + (mMatch ? Number(mMatch[1]) : 0);
  }
  const seasonsMatch = runtime.match(/(\d+)\s*season/i);
  if (seasonsMatch) return Number(seasonsMatch[1]) * 420;
  return type === "TV_SERIES" ? 360 : 125;
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in to view your CineMontage Wrapped." },
      { status: 401 }
    );
  }

  const requestedYear = Number(
    req.nextUrl.searchParams.get("year") || new Date().getUTCFullYear()
  );
  const year = Number.isNaN(requestedYear)
    ? new Date().getUTCFullYear()
    : requestedYear;

  const startOfYear = new Date(Date.UTC(year, 0, 1, 0, 0, 0));
  const endOfYear = new Date(Date.UTC(year + 1, 0, 1, 0, 0, 0));

  const [diaryRows, reviewRows] = await Promise.all([
    prisma.watchDiaryEntry.findMany({
      where: {
        userId: user.userId,
        watchedOn: { gte: startOfYear, lt: endOfYear },
      },
      orderBy: { watchedOn: "desc" },
      include: { title: true },
    }),
    prisma.roomReview.findMany({
      where: {
        userId: user.userId,
        createdAt: { gte: startOfYear, lt: endOfYear },
      },
      orderBy: [{ score: "desc" }, { updatedAt: "desc" }],
      include: { title: true },
    }),
  ]);

  // Combine unique watched titles (Diary entries + any reviewed titles even if not separately logged)
  const reviewByTitle = new Map(reviewRows.map((r) => [r.titleId, r]));
  const diaryByTitle = new Map(diaryRows.map((d) => [d.titleId, d]));

  const combinedMap = new Map<
    string,
    {
      title: (typeof diaryRows)[number]["title"];
      venue: "IMAX" | "THEATER" | "COUCH";
      watchedOn: string;
      myScore: number | null;
      inDiary: boolean;
    }
  >();

  for (const d of diaryRows) {
    const rev = reviewByTitle.get(d.titleId);
    combinedMap.set(d.titleId, {
      title: d.title,
      venue: (d.venue as "IMAX" | "THEATER" | "COUCH") || "COUCH",
      watchedOn: d.watchedOn.toISOString(),
      myScore: rev ? rev.score : null,
      inDiary: true,
    });
  }

  for (const r of reviewRows) {
    if (!combinedMap.has(r.titleId)) {
      combinedMap.set(r.titleId, {
        title: r.title,
        venue: "COUCH",
        watchedOn: r.createdAt.toISOString(),
        myScore: r.score,
        inDiary: false,
      });
    }
  }

  const items = Array.from(combinedMap.values());
  const totalTitles = items.length;
  const movieCount = items.filter((i) => i.title.type === "MOVIE").length;
  const seriesCount = items.filter((i) => i.title.type === "TV_SERIES").length;

  const totalMinutes = items.reduce(
    (sum, i) => sum + parseRuntimeMinutes(i.title.runtime, i.title.type),
    0
  );
  const totalHours = Math.round(totalMinutes / 60);

  const venueCounts = { IMAX: 0, THEATER: 0, COUCH: 0 };
  const langCounts = new Map<string, number>();
  const genreCounts = new Map<string, number>();

  for (const item of items) {
    // Only count viewing venues (IMAX / Theater / Couch) when explicitly logged in Watch Diary,
    // so imported or unlogged reviews are never falsely categorized as "Home Viewing".
    if (item.inDiary) {
      venueCounts[item.venue] = (venueCounts[item.venue] || 0) + 1;
    }
    langCounts.set(
      item.title.language,
      (langCounts.get(item.title.language) || 0) + 1
    );
    for (const g of item.title.genres) {
      genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
    }
  }

  const topGenres = Array.from(genreCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([name, count]) => ({ name, count }));

  const topLanguages = Array.from(langCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, count]) => ({ name, count }));

  const averageScore =
    reviewRows.length > 0
      ? Number(
          (
            reviewRows.reduce((s, r) => s + r.score, 0) / reviewRows.length
          ).toFixed(1)
        )
      : null;

  const topRatedReview = reviewRows[0] ?? null;
  const highestRatedTitle = topRatedReview
    ? {
        id: topRatedReview.title.id,
        slug: topRatedReview.title.slug,
        title: topRatedReview.title.title,
        type: topRatedReview.title.type as MediaType,
        releaseYear: topRatedReview.title.releaseYear,
        posterUrl: topRatedReview.title.posterUrl,
        score: topRatedReview.score,
        verdict: getVerdict(
          topRatedReview.score,
          topRatedReview.title.type as MediaType,
          {
            isClassic: isCatalogClassicMovie(
              topRatedReview.title.type as MediaType,
              topRatedReview.title.releaseYear
            ),
          }
        ),
      }
    : items[0]
      ? {
          id: items[0].title.id,
          slug: items[0].title.slug,
          title: items[0].title.title,
          type: items[0].title.type as MediaType,
          releaseYear: items[0].title.releaseYear,
          posterUrl: items[0].title.posterUrl,
          score: items[0].title.foundersCutScore,
          verdict: getVerdict(
            items[0].title.foundersCutScore,
            items[0].title.type as MediaType,
            {
              isClassic: isCatalogClassicMovie(
                items[0].title.type as MediaType,
                items[0].title.releaseYear
              ),
            }
          ),
        }
      : null;

  // Determine Cinema Persona
  let persona = "Cinema Explorer";
  if (venueCounts.IMAX >= Math.max(2, totalTitles * 0.35)) {
    persona = "IMAX & Dolby Purist";
  } else if (venueCounts.THEATER + venueCounts.IMAX > venueCounts.COUCH) {
    persona = "Big Screen Devotee";
  } else if (seriesCount > movieCount && seriesCount >= 2) {
    persona = "4K Binge Connoisseur";
  } else if (averageScore !== null && averageScore <= 2.6 && reviewRows.length >= 3) {
    persona = "Brutally Honest Critic";
  } else if (topLanguages.length >= 2) {
    persona = "Global Cinephile";
  }

  const diaryTimeline = diaryRows.map((d) => {
    const rev = reviewByTitle.get(d.titleId);
    const mediaType = d.title.type as MediaType;
    return {
      id: d.id,
      titleId: d.titleId,
      venue: d.venue as "IMAX" | "THEATER" | "COUCH",
      watchedOn: d.watchedOn.toISOString(),
      myScore: rev ? rev.score : null,
      myVerdict: rev
        ? getVerdict(rev.score, mediaType, {
            isClassic: isCatalogClassicMovie(mediaType, d.title.releaseYear),
          })
        : null,
      title: {
        id: d.title.id,
        slug: d.title.slug,
        title: d.title.title,
        type: mediaType,
        releaseYear: d.title.releaseYear,
        language: d.title.language,
        posterUrl: d.title.posterUrl,
        foundersCutScore: d.title.foundersCutScore,
      },
    };
  });

  // Ensure diaryByTitle is referenced so unused lint never fires
  void diaryByTitle;

  return NextResponse.json(
    {
      wrapped: {
        year,
        memberName: user.name,
        memberId: user.userId,
        persona,
        totalTitles,
        movieCount,
        seriesCount,
        totalHours,
        reviewCount: reviewRows.length,
        averageScore,
        venueCounts,
        topGenres,
        topLanguages,
        highestRatedTitle,
        diaryTimeline,
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
