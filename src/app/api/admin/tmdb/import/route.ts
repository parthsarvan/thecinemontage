import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  discoverTmdbTitles,
  getTmdbFullDetails,
  isOmdbConfigured,
  isTmdbConfigured,
  normalizeIndustryBucket,
} from "@/lib/tmdb";
import { resolveScoreOptionA } from "@/lib/sync";
import { attachPendingCriticImportsForTitle } from "@/lib/criticImporter";
import { type MediaType } from "@/lib/scoring";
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
    const industry = normalizeIndustryBucket(body.industry || body.languageCode || "ALL");
    const limit = Math.max(1, Math.min(50, Number(body.limit) || 20));
    const omdbEnabled = isOmdbConfigured();

    let imported = 0;
    let skippedExisting = 0;
    let skippedNoImdb = 0;
    let skippedNoRatings = 0;
    let countBoth = 0;
    let countImdbOnly = 0;
    let countRtOnly = 0;
    let countTmdbFallback = 0;
    const importedTitles: Array<{ title: string; year: number; score: number }> = [];

    const minTmdbFallbackVotes =
      industry === "BOLLYWOOD" ? 10 : industry === "OTHERS" ? 15 : 25;

    let page = 1;
    const maxPagesToScan = 10;

    while (imported < limit && page <= maxPagesToScan) {
      const discovery = await discoverTmdbTitles({
        yearStart,
        yearEnd,
        type,
        industry,
        page,
      });

      if (discovery.results.length === 0) break;

      for (const candidate of discovery.results) {
        if (imported >= limit) break;

        // Check existing by tmdbId + type first to save OMDb API calls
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

        if (details.imdbId) {
          const alreadyByImdb = await prisma.title.findUnique({
            where: { imdbId: details.imdbId },
            select: { id: true },
          });
          if (alreadyByImdb) {
            skippedExisting += 1;
            continue;
          }
        } else if (industry === "HOLLYWOOD" || industry === "ALL") {
          skippedNoImdb += 1;
          continue;
        }

        // Option A: Prefer IMDb / RT / Metacritic; fall back to TMDB /10 if missing
        const resolved = resolveScoreOptionA({
          platformScores: omdbEnabled
            ? {
                imdbScore: details.imdbScore,
                rottenTomatoesScore: details.rottenTomatoesScore,
                metacriticScore: details.metacriticScore,
              }
            : {},
          tmdbVoteAverage: details.tmdbVoteAverage,
          tmdbVoteCount: details.tmdbVoteCount,
          minTmdbFallbackVotes,
        });

        if (!resolved) {
          skippedNoRatings += 1;
          continue;
        }

        if (resolved.usedTmdbFallback) {
          countTmdbFallback += 1;
        } else if (details.imdbScore !== null && details.rottenTomatoesScore !== null) {
          countBoth += 1;
        } else if (details.imdbScore !== null) {
          countImdbOnly += 1;
        } else {
          countRtOnly += 1;
        }

        const foundersCutScore = resolved.score;

        // Unique slug generation
        const baseSlug = slugifyTitle(details.title, details.releaseYear);
        let slug = baseSlug;
        let suffix = 2;
        while (await prisma.title.findUnique({ where: { slug } })) {
          slug = `${baseSlug}-${suffix}`;
          suffix += 1;
        }

        const created = await prisma.title.create({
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
            trailerKey: details.trailerKey,
            watchProviders: details.watchProviders as unknown as object,
            isFeatured: foundersCutScore >= 4.3 && imported < 2,
            isPersonalReview: false,
            foundersCutScore,
            foundersCutReview: null,
            imdbScore: details.imdbScore,
            rottenTomatoesScore: details.rottenTomatoesScore,
            metacriticScore: details.metacriticScore,
          },
        });
        await attachPendingCriticImportsForTitle(created);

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
      mode: omdbEnabled ? "OPTION_A_OMDB_WITH_TMDB_FALLBACK" : "TMDB_BASELINE",
      industry,
      imported,
      skippedExisting,
      skippedNoImdb,
      skippedNoRatings,
      countBoth,
      countImdbOnly,
      countRtOnly,
      countTmdbFallback,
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
