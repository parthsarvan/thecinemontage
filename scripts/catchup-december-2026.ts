import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import {
  discoverTmdbByDateRange,
  getTmdbFullDetails,
  searchTmdb,
  type IndustryBucket,
} from "../src/lib/tmdb";
import { fetchRssReviewRadar } from "../src/lib/rss";
import {
  computeFoundersCutFromPlatforms,
  snapToSteppedScale,
  type MediaType,
} from "../src/lib/scoring";
import {
  generateCineMontageReview,
  generateSeasonReviewsWithGemini,
  GeminiRateLimitError,
  isGeminiConfigured,
} from "../src/lib/aiReview";
import {
  calibrateSeasonsForSeries,
  isSeasonUpcoming,
} from "../src/lib/seasons";
import { slugifyTitle } from "../src/lib/slug";

/**
 * Clean December 2026 Full Catalog Catch-Up (Hollywood, Bollywood, Others — Movies & TV Series)
 * - Sweeps genuine theatrical & major OTT releases from 2026-12-01 through 2026-12-31
 * - Also cross-checks active IGN / RT / IE / TOI RSS reviews + explicitly checks Angry Birds 3
 * - Respects Gemini free-tier pacing & never touches existing non-upcoming titles or personal reviews
 */

const DEC_START = "2026-12-01";
const DEC_END = "2026-12-31";
const TODAY_ISO = new Date().toISOString().slice(0, 10);

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateUniqueSlug(title: string, year: number): Promise<string> {
  const base = slugifyTitle(title, year);
  let slug = base;
  let n = 2;
  while (await prisma.title.findUnique({ where: { slug }, select: { id: true } })) {
    slug = `${base}-${n++}`;
  }
  return slug;
}

interface Candidate {
  tmdbId: number;
  type: MediaType;
  industry: Exclude<IndustryBucket, "ALL">;
  rssIgnScore?: number | null;
  sourceLabel: string;
}

async function main() {
  const maxGemini = 35;
  let geminiUsed = 0;
  let geminiRateLimited = false;
  let importedReleased = 0;
  let importedUpcoming = 0;
  let skippedExisting = 0;
  let skippedLowQuality = 0;

  const seen = new Map<string, Candidate>();
  const addCandidate = (c: Candidate) => {
    const key = `${c.type}:${c.tmdbId}`;
    const prev = seen.get(key);
    if (!prev) {
      seen.set(key, c);
    } else if (c.rssIgnScore && !prev.rssIgnScore) {
      prev.rssIgnScore = c.rssIgnScore;
    }
  };

  console.log(`\n=== December 2026 Full Catch-Up Sweep (${DEC_START} → ${DEC_END}, today=${TODAY_ISO}) ===`);

  // 1. Explicitly search for The Angry Birds Movie 3 (reported by Founder from IGN!)
  try {
    const abResults = await searchTmdb("Angry Birds Movie 3", "MOVIE");
    for (const r of abResults) {
      if (/angry birds/i.test(r.title) && (r.releaseYear ?? 0) >= 2026) {
        addCandidate({
          tmdbId: r.tmdbId,
          type: "MOVIE",
          industry: "HOLLYWOOD",
          sourceLabel: "explicit:angry-birds-3",
        });
      }
    }
  } catch (err) {
    console.warn("Angry Birds 3 explicit search failed:", err instanceof Error ? err.message : err);
  }

  // 2. Pull fresh IGN / IE / BH RSS reviews (December 2026 releases!)
  try {
    const rssItems = await fetchRssReviewRadar({
      sources: ["IGN", "INDIAN_EXPRESS", "BOLLYWOOD_HUNGAMA"],
      maxAgeHours: 24 * 27,
      maxItemsPerSource: 20,
    });
    for (const item of rssItems) {
      if (!item.cleanTitle) continue;
      const matches = await searchTmdb(item.cleanTitle, item.suggestedType);
      const best = matches.find(
        (m) => (m.releaseYear ?? 0) >= 2026 && m.posterUrl
      );
      if (best) {
        addCandidate({
          tmdbId: best.tmdbId,
          type: best.type,
          industry: item.source === "IGN" ? "HOLLYWOOD" : "BOLLYWOOD",
          rssIgnScore:
            item.source === "IGN" && item.extractedScore !== null
              ? item.extractedScore
              : null,
          sourceLabel: `rss:${item.source}`,
        });
      }
      await delay(100);
    }
  } catch (err) {
    console.warn("RSS sweep warning:", err instanceof Error ? err.message : err);
  }

  // 3. TMDB Discover sweep across Hollywood, Bollywood, Others (Movies & TV Series, pages 1–2)
  const buckets: Array<{
    industry: Exclude<IndustryBucket, "ALL">;
    type: MediaType;
    pages: number;
    minVotes: number;
  }> = [
    { industry: "HOLLYWOOD", type: "MOVIE", pages: 3, minVotes: 12 },
    { industry: "HOLLYWOOD", type: "TV_SERIES", pages: 2, minVotes: 8 },
    { industry: "BOLLYWOOD", type: "MOVIE", pages: 2, minVotes: 4 },
    { industry: "BOLLYWOOD", type: "TV_SERIES", pages: 2, minVotes: 3 },
    { industry: "OTHERS", type: "MOVIE", pages: 2, minVotes: 15 },
    { industry: "OTHERS", type: "TV_SERIES", pages: 2, minVotes: 8 },
  ];

  for (const b of buckets) {
    for (let page = 1; page <= b.pages; page++) {
      try {
        const res = await discoverTmdbByDateRange({
          dateGte: DEC_START,
          dateLte: DEC_END,
          type: b.type,
          industry: b.industry,
          minVotesOverride: b.minVotes,
          useEpisodeAirDate: false,
          page,
        });
        for (const r of res.results) {
          addCandidate({
            tmdbId: r.id,
            type: b.type,
            industry: b.industry,
            sourceLabel: `discover:${b.industry}:${b.type}:p${page}`,
          });
        }
        await delay(120);
      } catch (err) {
        console.warn(`Discover warning (${b.industry}/${b.type}/p${page}):`, err instanceof Error ? err.message : err);
      }
    }
  }

  console.log(`Collected ${seen.size} unique December 2026 candidates. Filtering & importing missing titles...`);

  for (const cand of seen.values()) {
    const existing = await prisma.title.findFirst({
      where: { tmdbId: cand.tmdbId, type: cand.type },
      select: { id: true, slug: true, isUpcoming: true, title: true },
    });
    if (existing) {
      skippedExisting += 1;
      continue;
    }

    try {
      const details = await getTmdbFullDetails(cand.tmdbId, cand.type);

      // Quality gate: must have real poster + synopsis
      if (!details.posterUrl || !details.intro || details.intro.length < 30) {
        skippedLowQuality += 1;
        continue;
      }

      if (details.imdbId) {
        const byImdb = await prisma.title.findUnique({
          where: { imdbId: details.imdbId },
          select: { id: true },
        });
        if (byImdb) {
          skippedExisting += 1;
          continue;
        }
      }

      const relIso = details.releaseDate;
      const isUpcoming = !relIso || relIso > TODAY_ISO;

      const hasPlatformRatings = Boolean(
        details.imdbScore ||
          details.rottenTomatoesScore ||
          details.metacriticScore ||
          details.letterboxdScore ||
          details.traktScore ||
          cand.rssIgnScore
      );

      // Keep catalog strictly clean to genuine theatrical / major OTT releases
      const hasMajorDistribution =
        details.watchProviders.length > 0 ||
        Boolean(details.networkOrStudio) ||
        cand.sourceLabel.startsWith("explicit:") ||
        cand.sourceLabel.startsWith("rss:");

      const minVotesToKeep =
        cand.industry === "HOLLYWOOD" ? 12 : cand.industry === "BOLLYWOOD" ? 4 : 15;

      if (!hasPlatformRatings && details.tmdbVoteCount < minVotesToKeep && !hasMajorDistribution) {
        skippedLowQuality += 1;
        continue;
      }

      const computed = computeFoundersCutFromPlatforms({
        imdbScore: details.imdbScore,
        rottenTomatoesScore: details.rottenTomatoesScore,
        metacriticScore: details.metacriticScore,
        ignScore: cand.rssIgnScore ?? null,
        letterboxdScore: details.letterboxdScore,
        traktScore: details.traktScore,
      });

      const resolvedScore = isUpcoming
        ? 0
        : computed
          ? computed.snappedScore
          : details.tmdbVoteAverage > 0 && details.tmdbVoteCount >= 4
            ? snapToSteppedScale(details.tmdbVoteAverage / 2)
            : null;

      if (!isUpcoming && resolvedScore === null) {
        skippedLowQuality += 1;
        continue;
      }

      const finalScore = resolvedScore ?? 0;

      // Generate unified Gemini review for released titles (within free-tier cap)
      let mainReview: string | null = null;
      if (
        !isUpcoming &&
        finalScore > 0 &&
        isGeminiConfigured() &&
        geminiUsed < maxGemini &&
        !geminiRateLimited
      ) {
        try {
          const gen = await generateCineMontageReview({
            title: details.title,
            type: details.type,
            releaseYear: details.releaseYear,
            language: details.language,
            runtime: details.runtime,
            genres: details.genres,
            castMembers: details.castMembers,
            intro: details.intro,
            foundersCutScore: finalScore,
            tmdbId: details.tmdbId,
            watchProviderNames: details.watchProviders.map((p) => p.name),
          });
          mainReview = gen.review;
          geminiUsed += 1;
          await delay(4200); // Stay safely under Gemini free tier 15 RPM!
        } catch (err) {
          if (err instanceof GeminiRateLimitError) {
            geminiRateLimited = true;
          } else {
            console.warn(`  ! Review skipped for ${details.title}:`, err instanceof Error ? err.message : err);
          }
        }
      }

      let calibratedSeasons =
        details.type === "TV_SERIES" && details.seasons.length > 0
          ? calibrateSeasonsForSeries({
              incomingSeasons: details.seasons,
              seriesFoundersCutScore: finalScore,
              seriesFoundersCutReview: mainReview,
              seriesTmdbVoteAverage: details.tmdbVoteAverage,
              isSeriesUpcoming: isUpcoming,
            })
          : [];

      if (
        !isUpcoming &&
        details.type === "TV_SERIES" &&
        calibratedSeasons.length > 0 &&
        isGeminiConfigured() &&
        geminiUsed < maxGemini &&
        !geminiRateLimited
      ) {
        const airedNeeding = calibratedSeasons.filter(
          (s) => !isSeasonUpcoming(s.airDate) && !s.review?.trim()
        );
        if (airedNeeding.length > 0) {
          try {
            const sRes = await generateSeasonReviewsWithGemini({
              title: details.title,
              releaseYear: details.releaseYear,
              language: details.language,
              genres: details.genres,
              castMembers: details.castMembers,
              networkOrStudio: details.networkOrStudio,
              intro: details.intro,
              seriesFoundersCutScore: finalScore,
              tmdbId: details.tmdbId,
              seasons: airedNeeding.map((s) => ({
                seasonNumber: s.seasonNumber,
                name: s.name,
                episodeCount: s.episodeCount,
                airDate: s.airDate,
                overview: s.overview ?? null,
                score: s.score ?? null,
              })),
            });
            geminiUsed += 1;
            calibratedSeasons = calibratedSeasons.map((s) =>
              sRes.reviewsBySeason[s.seasonNumber]
                ? { ...s, review: sRes.reviewsBySeason[s.seasonNumber] }
                : s
            );
            await delay(4200);
          } catch (err) {
            if (err instanceof GeminiRateLimitError) geminiRateLimited = true;
          }
        }
      }

      const slug = await generateUniqueSlug(details.title, details.releaseYear);
      await prisma.title.create({
        data: {
          slug,
          tmdbId: details.tmdbId,
          imdbId: details.imdbId,
          title: details.title,
          type: details.type,
          releaseYear: details.releaseYear,
          releaseDate: relIso ? new Date(`${relIso}T00:00:00Z`) : null,
          runtime: details.runtime,
          status: details.status,
          language: details.language,
          tagline: details.tagline,
          certification: details.certification,
          directorOrCreator: details.directorOrCreator,
          networkOrStudio: details.networkOrStudio,
          digitalReleaseDate: details.digitalReleaseDate
            ? new Date(`${details.digitalReleaseDate}T00:00:00Z`)
            : null,
          seasons:
            calibratedSeasons.length > 0
              ? (calibratedSeasons as unknown as object)
              : undefined,
          budget: details.budget !== null ? BigInt(details.budget) : null,
          revenue: details.revenue !== null ? BigInt(details.revenue) : null,
          genres: details.genres,
          castMembers: details.castMembers,
          castDetails:
            details.castDetails.length > 0
              ? (details.castDetails as unknown as object)
              : undefined,
          intro: details.intro,
          posterUrl: details.posterUrl,
          backdropUrl: details.backdropUrl,
          trailerKey: details.trailerKey,
          watchProviders:
            details.watchProviders.length > 0
              ? (details.watchProviders as unknown as object)
              : undefined,
          isFeatured: false,
          isUpcoming,
          foundersCutScore: finalScore,
          foundersCutReview: mainReview,
          imdbScore: details.imdbScore,
          rottenTomatoesScore: details.rottenTomatoesScore,
          metacriticScore: details.metacriticScore,
          ignScore: cand.rssIgnScore ?? null,
          letterboxdScore: details.letterboxdScore,
          traktScore: details.traktScore,
        },
      });

      if (isUpcoming) {
        importedUpcoming += 1;
        console.log(
          `  + [COMING SOON] ${details.title} (${details.type}, ${details.language}, ${relIso ?? "TBA"}) [${cand.sourceLabel}]`
        );
      } else {
        importedReleased += 1;
        console.log(
          `  + [LIVE ${finalScore}/5] ${details.title} (${details.type}, ${details.language}, ${relIso}) ${mainReview ? "✨ review" : "(review queued)"} [${cand.sourceLabel}]`
        );
      }
      await delay(150);
    } catch (err) {
      console.warn(`  ! Failed candidate ${cand.type}:${cand.tmdbId}:`, err instanceof Error ? err.message : err);
    }
  }

  console.log(
    `\n=== DONE: +${importedReleased} live, +${importedUpcoming} upcoming, ${skippedExisting} already in DB, ${skippedLowQuality} filtered out, ${geminiUsed} Gemini calls ===`
  );
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
