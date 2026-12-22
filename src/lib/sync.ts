import { prisma } from "./prisma";
import {
  discoverTmdbRecentWindow,
  fetchOmdbRatings,
  getTmdbFullDetails,
  INDUSTRY_LANGUAGE_NAMES,
  isOmdbConfigured,
  isTmdbConfigured,
  searchTmdb,
  type IndustryBucket,
  type TmdbFullDetails,
} from "./tmdb";
import { fetchRssReviewRadar, type RssSourceKey } from "./rss";
import {
  computeFoundersCutFromPlatforms,
  snapToSteppedScale,
  type MediaType,
  type PlatformScoresInput,
} from "./scoring";
import { slugifyTitle } from "./slug";

export type SyncIndustry = Exclude<IndustryBucket, "ALL">;

export interface SyncRunOutcome {
  id: string;
  industry: SyncIndustry;
  trigger: "CRON" | "MANUAL";
  status: "SUCCESS" | "ERROR";
  importedCount: number;
  refreshedCount: number;
  rssMatchedCount: number;
  skippedCount: number;
  importedTitles: Array<{ title: string; type: MediaType; score: number }>;
  summary: string;
  errorMessage: string | null;
}

/**
 * Option A Scoring Logic:
 * 1. Always prefer real platform scores (IMDb, RT, Metacritic, Indian Express, etc.).
 * 2. If none exist yet (common for brand-new Bollywood / Korean / Japanese releases),
 *    fall back to TMDB's /10 audience rating when vote count meets threshold.
 */
export function resolveScoreOptionA(params: {
  platformScores: PlatformScoresInput;
  tmdbVoteAverage: number;
  tmdbVoteCount: number;
  minTmdbFallbackVotes: number;
}): { score: number; usedTmdbFallback: boolean } | null {
  const computed = computeFoundersCutFromPlatforms(params.platformScores);
  if (computed) {
    return { score: computed.snappedScore, usedTmdbFallback: false };
  }

  if (
    params.tmdbVoteAverage > 0 &&
    params.tmdbVoteCount >= params.minTmdbFallbackVotes
  ) {
    return {
      score: snapToSteppedScale(params.tmdbVoteAverage / 2),
      usedTmdbFallback: true,
    };
  }

  return null;
}

async function generateUniqueSlug(title: string, releaseYear: number): Promise<string> {
  const baseSlug = slugifyTitle(title, releaseYear);
  let slug = baseSlug;
  let suffix = 2;
  while (await prisma.title.findUnique({ where: { slug }, select: { id: true } })) {
    slug = `${baseSlug}-${suffix}`;
    suffix += 1;
  }
  return slug;
}

async function createTitleFromDetails(params: {
  details: TmdbFullDetails;
  extraScores?: Partial<PlatformScoresInput>;
  foundersCutScore: number;
}) {
  const { details, extraScores, foundersCutScore } = params;
  const slug = await generateUniqueSlug(details.title, details.releaseYear);

  return prisma.title.create({
    data: {
      slug,
      tmdbId: details.tmdbId,
      imdbId: details.imdbId,
      title: details.title,
      type: details.type,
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
      posterUrl: details.posterUrl!,
      backdropUrl: details.backdropUrl,
      isFeatured: false,
      isPersonalReview: false,
      foundersCutScore,
      foundersCutReview: null,
      imdbScore: details.imdbScore,
      rottenTomatoesScore: details.rottenTomatoesScore,
      metacriticScore: details.metacriticScore,
      indianExpressScore: extraScores?.indianExpressScore ?? null,
    },
  });
}

function titleMatchesIndustry(
  details: TmdbFullDetails,
  industry: SyncIndustry
): boolean {
  const allowed = INDUSTRY_LANGUAGE_NAMES[industry];
  return allowed.includes(details.language);
}

/**
 * Runs a complete automated sync for one industry bucket (HOLLYWOOD, BOLLYWOOD, or OTHERS):
 * - Step A: Discover Movies & TV Series from rolling 7-day release window (Option A scoring)
 * - Step B: Enrich & discover from live RSS Review Radar (IGN / Indian Express / Bollywood Hungama)
 * - Step C: Auto-refresh opening-week scores (last 30 days, non-personal titles missing IMDb/RT/Metacritic)
 * - Step D: Persist a SyncRun audit entry in PostgreSQL
 */
export async function runIndustrySync(
  industry: SyncIndustry,
  trigger: "CRON" | "MANUAL" = "CRON"
): Promise<SyncRunOutcome> {
  if (!isTmdbConfigured()) {
    const run = await prisma.syncRun.create({
      data: {
        industry,
        trigger,
        status: "ERROR",
        errorMessage: "TMDB credentials are not configured.",
        summary: "Skipped: TMDB credentials missing.",
      },
    });
    return {
      id: run.id,
      industry,
      trigger,
      status: "ERROR",
      importedCount: 0,
      refreshedCount: 0,
      rssMatchedCount: 0,
      skippedCount: 0,
      importedTitles: [],
      summary: run.summary || "",
      errorMessage: run.errorMessage,
    };
  }

  let importedCount = 0;
  let refreshedCount = 0;
  let rssMatchedCount = 0;
  let skippedCount = 0;
  const importedTitles: Array<{ title: string; type: MediaType; score: number }> =
    [];

  try {
    const minFallbackVotes =
      industry === "HOLLYWOOD" ? 20 : industry === "BOLLYWOOD" ? 5 : 10;

    // ------------------------------------------------------------------
    // STEP A: Rolling 7-Day New Releases (Movies + TV Series)
    // ------------------------------------------------------------------
    const quotas: Array<{ type: MediaType; maxNew: number }> = [
      { type: "MOVIE", maxNew: 10 },
      { type: "TV_SERIES", maxNew: 6 },
    ];

    for (const quota of quotas) {
      let addedForType = 0;
      for (let page = 1; page <= 2 && addedForType < quota.maxNew; page++) {
        const discovery = await discoverTmdbRecentWindow({
          daysBack: 7,
          daysAhead: 3,
          type: quota.type,
          industry,
          page,
        });

        if (discovery.results.length === 0) break;

        for (const candidate of discovery.results) {
          if (addedForType >= quota.maxNew) break;

          const existingByTmdb = await prisma.title.findFirst({
            where: { tmdbId: candidate.id, type: quota.type },
            select: { id: true },
          });
          if (existingByTmdb) {
            skippedCount += 1;
            continue;
          }

          const details = await getTmdbFullDetails(candidate.id, quota.type);
          if (!details.posterUrl || !details.intro) {
            skippedCount += 1;
            continue;
          }

          if (details.imdbId) {
            const existingByImdb = await prisma.title.findUnique({
              where: { imdbId: details.imdbId },
              select: { id: true },
            });
            if (existingByImdb) {
              skippedCount += 1;
              continue;
            }
          }

          const resolved = resolveScoreOptionA({
            platformScores: {
              imdbScore: details.imdbScore,
              rottenTomatoesScore: details.rottenTomatoesScore,
              metacriticScore: details.metacriticScore,
            },
            tmdbVoteAverage: details.tmdbVoteAverage,
            tmdbVoteCount: details.tmdbVoteCount,
            minTmdbFallbackVotes: minFallbackVotes,
          });

          if (!resolved) {
            skippedCount += 1;
            continue;
          }

          await createTitleFromDetails({
            details,
            foundersCutScore: resolved.score,
          });

          addedForType += 1;
          importedCount += 1;
          importedTitles.push({
            title: details.title,
            type: quota.type,
            score: resolved.score,
          });
        }

        if (page >= discovery.totalPages) break;
      }
    }

    // ------------------------------------------------------------------
    // STEP B: Live RSS Review Radar (Last 72 Hours)
    // ------------------------------------------------------------------
    const rssSources: RssSourceKey[] =
      industry === "HOLLYWOOD"
        ? ["IGN", "INDIAN_EXPRESS"]
        : industry === "BOLLYWOOD"
          ? ["INDIAN_EXPRESS", "BOLLYWOOD_HUNGAMA"]
          : [];

    if (rssSources.length > 0) {
      const rssItems = await fetchRssReviewRadar({
        sources: rssSources,
        maxAgeHours: 72,
        fetchIndianExpressRatings: true,
        maxItemsPerSource: 8,
      });

      for (const item of rssItems) {
        if (item.cleanTitle.length < 2) continue;

        const hits = await searchTmdb(item.cleanTitle, item.suggestedType);
        const bestHit = hits.find((h) => Boolean(h.posterUrl)) ?? hits[0];
        if (!bestHit) continue;

        const existing = await prisma.title.findFirst({
          where: { tmdbId: bestHit.tmdbId, type: bestHit.type },
        });

        // If already in DB and Indian Express gave a new /5 score, update non-personal titles
        if (existing) {
          if (
            !existing.isPersonalReview &&
            item.source === "INDIAN_EXPRESS" &&
            item.extractedScore !== null &&
            existing.indianExpressScore !== item.extractedScore
          ) {
            const recomputed = computeFoundersCutFromPlatforms({
              imdbScore: existing.imdbScore,
              rottenTomatoesScore: existing.rottenTomatoesScore,
              metacriticScore: existing.metacriticScore,
              ignScore: existing.ignScore,
              indianExpressScore: item.extractedScore,
              toiScore: existing.toiScore,
              letterboxdScore: existing.letterboxdScore,
              justWatchScore: existing.justWatchScore,
              traktScore: existing.traktScore,
              bollywoodHungamaScore: existing.bollywoodHungamaScore,
              moctaleScore: existing.moctaleScore,
            });
            if (recomputed) {
              await prisma.title.update({
                where: { id: existing.id },
                data: {
                  indianExpressScore: item.extractedScore,
                  foundersCutScore: recomputed.snappedScore,
                },
              });
              rssMatchedCount += 1;
              refreshedCount += 1;
            }
          }
          continue;
        }

        // Not in DB yet -> check details & industry match before importing
        const details = await getTmdbFullDetails(bestHit.tmdbId, bestHit.type);
        if (!details.posterUrl || !details.intro) continue;
        if (!titleMatchesIndustry(details, industry)) continue;

        if (details.imdbId) {
          const dupByImdb = await prisma.title.findUnique({
            where: { imdbId: details.imdbId },
            select: { id: true },
          });
          if (dupByImdb) continue;
        }

        const extraIeScore =
          item.source === "INDIAN_EXPRESS" ? item.extractedScore : null;

        const resolved = resolveScoreOptionA({
          platformScores: {
            imdbScore: details.imdbScore,
            rottenTomatoesScore: details.rottenTomatoesScore,
            metacriticScore: details.metacriticScore,
            indianExpressScore: extraIeScore,
          },
          tmdbVoteAverage: details.tmdbVoteAverage,
          tmdbVoteCount: details.tmdbVoteCount,
          minTmdbFallbackVotes: minFallbackVotes,
        });

        if (!resolved) continue;

        await createTitleFromDetails({
          details,
          extraScores: { indianExpressScore: extraIeScore },
          foundersCutScore: resolved.score,
        });

        importedCount += 1;
        rssMatchedCount += 1;
        importedTitles.push({
          title: details.title,
          type: details.type,
          score: resolved.score,
        });
      }
    }

    // ------------------------------------------------------------------
    // STEP C: Refresh Opening-Week Scores (Last 30 Days, Non-Personal Only)
    // ------------------------------------------------------------------
    if (isOmdbConfigured()) {
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const languages = INDUSTRY_LANGUAGE_NAMES[industry];

      const needsRefresh = await prisma.title.findMany({
        where: {
          isPersonalReview: false,
          imdbId: { not: null },
          language: { in: languages },
          OR: [
            { createdAt: { gte: thirtyDaysAgo } },
            { releaseDate: { gte: thirtyDaysAgo } },
          ],
          AND: [
            {
              OR: [
                { imdbScore: null },
                { rottenTomatoesScore: null },
                { metacriticScore: null },
              ],
            },
          ],
        },
        orderBy: { createdAt: "desc" },
        take: 12,
      });

      for (const t of needsRefresh) {
        if (!t.imdbId) continue;
        const fresh = await fetchOmdbRatings(t.imdbId);
        const nextImdb = fresh.imdbScore ?? t.imdbScore;
        const nextRt = fresh.rottenTomatoesScore ?? t.rottenTomatoesScore;
        const nextMeta = fresh.metacriticScore ?? t.metacriticScore;

        const changed =
          nextImdb !== t.imdbScore ||
          nextRt !== t.rottenTomatoesScore ||
          nextMeta !== t.metacriticScore;

        if (!changed) continue;

        const recomputed = computeFoundersCutFromPlatforms({
          imdbScore: nextImdb,
          rottenTomatoesScore: nextRt,
          metacriticScore: nextMeta,
          ignScore: t.ignScore,
          indianExpressScore: t.indianExpressScore,
          toiScore: t.toiScore,
          letterboxdScore: t.letterboxdScore,
          justWatchScore: t.justWatchScore,
          traktScore: t.traktScore,
          bollywoodHungamaScore: t.bollywoodHungamaScore,
          moctaleScore: t.moctaleScore,
        });

        await prisma.title.update({
          where: { id: t.id },
          data: {
            imdbScore: nextImdb,
            rottenTomatoesScore: nextRt,
            metacriticScore: nextMeta,
            foundersCutScore: recomputed
              ? recomputed.snappedScore
              : t.foundersCutScore,
          },
        });
        refreshedCount += 1;
      }
    }

    const summary = `${industry}: +${importedCount} added, ${refreshedCount} scores refreshed, ${rssMatchedCount} RSS matched, ${skippedCount} skipped.`;

    const run = await prisma.syncRun.create({
      data: {
        industry,
        trigger,
        status: "SUCCESS",
        importedCount,
        refreshedCount,
        rssMatchedCount,
        skippedCount,
        summary,
      },
    });

    return {
      id: run.id,
      industry,
      trigger,
      status: "SUCCESS",
      importedCount,
      refreshedCount,
      rssMatchedCount,
      skippedCount,
      importedTitles,
      summary,
      errorMessage: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown sync error";
    const run = await prisma.syncRun.create({
      data: {
        industry,
        trigger,
        status: "ERROR",
        importedCount,
        refreshedCount,
        rssMatchedCount,
        skippedCount,
        summary: `${industry} sync failed: ${message.slice(0, 180)}`,
        errorMessage: message,
      },
    });
    return {
      id: run.id,
      industry,
      trigger,
      status: "ERROR",
      importedCount,
      refreshedCount,
      rssMatchedCount,
      skippedCount,
      importedTitles,
      summary: run.summary || "",
      errorMessage: message,
    };
  }
}
