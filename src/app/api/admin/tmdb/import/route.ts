import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  discoverTmdbTitles,
  getTmdbFullDetails,
  isOmdbConfigured,
  isTmdbConfigured,
} from "@/lib/tmdb";
import {
  computeFoundersCutFromPlatforms,
  snapToSteppedScale,
  type MediaType,
} from "@/lib/scoring";
import { slugifyTitle } from "@/lib/slug";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    if (!isTmdbConfigured()) {
      return NextResponse.json(
        { error: "TMDB API credentials are not configured in .env." },
        { status: 503 }
      );
    }

    const body = await request.json();
    const yearStart = Math.max(2000, Math.min(2026, Number(body.yearStart) || 2020));
    const yearEnd = Math.max(yearStart, Math.min(2026, Number(body.yearEnd) || 2026));
    const type: MediaType = body.type === "TV_SERIES" ? "TV_SERIES" : "MOVIE";
    const languageCode = String(body.languageCode || "ALL");
    const limit = Math.max(1, Math.min(50, Number(body.limit) || 20));
    const omdbEnabled = isOmdbConfigured();

    let imported = 0;
    let skippedExisting = 0;
    let skippedNoImdb = 0;
    let skippedNoRatings = 0;
    let countBoth = 0;
    let countImdbOnly = 0;
    let countRtOnly = 0;
    const importedTitles: Array<{ title: string; year: number; score: number }> = [];

    let page = 1;
    const maxPagesToScan = 10;

    while (imported < limit && page <= maxPagesToScan) {
      const discovery = await discoverTmdbTitles({
        yearStart,
        yearEnd,
        type,
        languageCode,
        page,
      });

      if (discovery.results.length === 0) break;

      for (const candidate of discovery.results) {
        if (imported >= limit) break;

        // Check existing by tmdbId + type first to save API calls
        const alreadyByTmdb = await prisma.title.findFirst({
          where: { tmdbId: candidate.id, type },
          select: { id: true },
        });
        if (alreadyByTmdb) {
          skippedExisting += 1;
          continue;
        }

        const details = await getTmdbFullDetails(candidate.id, type);

        if (!details.posterUrl || !details.intro) {
          continue;
        }

        // Strict rule: must have an IMDb ID
        if (!details.imdbId) {
          skippedNoImdb += 1;
          continue;
        }

        // Check existing by imdbId or slug
        const alreadyByImdb = await prisma.title.findUnique({
          where: { imdbId: details.imdbId },
          select: { id: true },
        });
        if (alreadyByImdb) {
          skippedExisting += 1;
          continue;
        }

        let foundersCutScore: number;

        if (omdbEnabled) {
          // Keep if IMDb exists, RT exists, or both exist; skip only if neither exists
          if (details.imdbScore === null && details.rottenTomatoesScore === null) {
            skippedNoRatings += 1;
            continue;
          }
          if (details.imdbScore !== null && details.rottenTomatoesScore !== null) {
            countBoth += 1;
          } else if (details.imdbScore !== null) {
            countImdbOnly += 1;
          } else {
            countRtOnly += 1;
          }
          const computed = computeFoundersCutFromPlatforms({
            imdbScore: details.imdbScore,
            rottenTomatoesScore: details.rottenTomatoesScore,
          });
          foundersCutScore = computed ? computed.snappedScore : 3.5;
        } else {
          // Fallback when OMDb key is not yet added: convert TMDB 10-scale baseline to snapped 5-scale
          const baseline = details.tmdbVoteAverage > 0 ? details.tmdbVoteAverage / 2 : 3.5;
          foundersCutScore = snapToSteppedScale(baseline);
        }

        // Unique slug generation
        const baseSlug = slugifyTitle(details.title, details.releaseYear);
        let slug = baseSlug;
        let suffix = 2;
        while (await prisma.title.findUnique({ where: { slug } })) {
          slug = `${baseSlug}-${suffix}`;
          suffix += 1;
        }

        await prisma.title.create({
          data: {
            slug,
            tmdbId: details.tmdbId,
            imdbId: details.imdbId,
            title: details.title,
            type,
            releaseYear: details.releaseYear,
            releaseDate: details.releaseDate
              ? new Date(`${details.releaseDate}T00:00:00Z`)
              : null,
            runtime: details.runtime,
            status: details.status,
            language: details.language,
            budget: details.budget !== null ? BigInt(Math.round(details.budget)) : null,
            revenue: details.revenue !== null ? BigInt(Math.round(details.revenue)) : null,
            genres: details.genres,
            castMembers: details.castMembers,
            castDetails: details.castDetails as unknown as object,
            intro: details.intro,
            posterUrl: details.posterUrl,
            backdropUrl: details.backdropUrl,
            isFeatured: foundersCutScore >= 4.3 && imported < 2,
            isPersonalReview: false,
            foundersCutScore,
            foundersCutReview: null,
            imdbScore: details.imdbScore,
            rottenTomatoesScore: details.rottenTomatoesScore,
          },
        });

        imported += 1;
        importedTitles.push({
          title: details.title,
          year: details.releaseYear,
          score: foundersCutScore,
        });
      }

      if (page >= discovery.totalPages) break;
      page += 1;
    }

    return NextResponse.json({
      mode: omdbEnabled
        ? "IMDB_OR_RT"
        : "TMDB_WITH_IMDB_ID_BASELINE",
      imported,
      skippedExisting,
      skippedNoImdb,
      skippedNoRatings,
      countBoth,
      countImdbOnly,
      countRtOnly,
      importedTitles,
    });
  } catch (error) {
    console.error("POST /api/admin/tmdb/import error:", error);
    return NextResponse.json(
      { error: "Batch import failed. Check TMDB/OMDb credentials and try again." },
      { status: 500 }
    );
  }
}
