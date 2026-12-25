import { prisma } from "./prisma";
import {
  discoverTmdbRecentWindow,
  discoverTmdbUpcoming,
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
import { dispatchReviewLiveNotifications } from "./notifications";
import {
  generateCineMontageReview,
  isGeminiConfigured,
  syncVerdictLineInReview,
  type ReviewGenerationInput,
} from "./aiReview";
import {
  computeFoundersCutFromPlatforms,
  getVerdict,
  snapToSteppedScale,
  type MediaType,
  type PlatformScoresInput,
} from "./scoring";
import { slugifyTitle } from "./slug";

export type SyncIndustry = Exclude<IndustryBucket, "ALL">;
export type SyncJobType = SyncIndustry | "REFRESH" | "UPCOMING";

export interface SyncRunOutcome {
  id: string;
  industry: SyncJobType;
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

async function tryAutoGenerateReview(
  input: ReviewGenerationInput
): Promise<string | null> {
  if (!isGeminiConfigured()) return null;
  try {
    const res = await generateCineMontageReview(input);
    return res.review;
  } catch (err) {
    console.warn(
      `[aiReview] Skipping auto-review for "${input.title}":`,
      err instanceof Error ? err.message : err
    );
    return null;
  }
}

/**
 * Keeps an AI-generated written review aligned when a non-personal title's
 * score changes during automatic sync:
 * - Never touches Founder's personal reviews (`isPersonalReview = true`).
 * - If the verdict tier changed (e.g. 3.5 -> 2.7), regenerates the full review
 *   so the language and headline match the new tier.
 * - If the score shifted within the same tier (e.g. 4.3 -> 4.5), updates the
 *   Final Call line immediately with zero API calls.
 */
async function resolveReviewForScoreUpdate(params: {
  existingReview: string | null;
  isPersonalReview: boolean;
  oldScore: number;
  newScore: number;
  input: ReviewGenerationInput;
}): Promise<string | undefined> {
  if (params.isPersonalReview || !params.existingReview?.trim()) {
    return undefined;
  }
  if (Math.abs(params.newScore - params.oldScore) <= 1e-6) {
    return undefined;
  }

  const oldTier = getVerdict(params.oldScore, params.input.type).tier;
  const newTier = getVerdict(params.newScore, params.input.type).tier;

  if (oldTier !== newTier) {
    const regenerated = await tryAutoGenerateReview(params.input);
    if (regenerated) return regenerated;
  }

  return syncVerdictLineInReview(
    params.existingReview,
    params.newScore,
    params.input.type
  );
}

async function createTitleFromDetails(params: {
  details: TmdbFullDetails;
  extraScores?: Partial<PlatformScoresInput>;
  foundersCutScore: number;
  isUpcoming?: boolean;
}) {
  const { details, extraScores, foundersCutScore, isUpcoming = false } = params;
  const slug = await generateUniqueSlug(details.title, details.releaseYear);

  const autoReview = !isUpcoming
    ? await tryAutoGenerateReview({
        title: details.title,
        type: details.type,
        releaseYear: details.releaseYear,
        language: details.language,
        runtime: details.runtime,
        genres: details.genres,
        castMembers: details.castMembers,
        intro: details.intro,
        foundersCutScore,
        tmdbId: details.tmdbId,
        watchProviderNames: details.watchProviders.map((p) => p.name),
      })
    : null;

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
      trailerKey: details.trailerKey,
      watchProviders: details.watchProviders as unknown as object,
      isFeatured: false,
      isUpcoming,
      isPersonalReview: false,
      foundersCutScore: isUpcoming ? 0 : foundersCutScore,
      foundersCutReview: autoReview,
      imdbScore: isUpcoming ? null : details.imdbScore,
      rottenTomatoesScore: isUpcoming ? null : details.rottenTomatoesScore,
      metacriticScore: isUpcoming ? null : details.metacriticScore,
      indianExpressScore: isUpcoming
        ? null
        : extraScores?.indianExpressScore ?? null,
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
            select: {
              id: true,
              isUpcoming: true,
              isPersonalReview: true,
              foundersCutReview: true,
            },
          });
          if (existingByTmdb && !existingByTmdb.isUpcoming) {
            skippedCount += 1;
            continue;
          }

          const details = await getTmdbFullDetails(candidate.id, quota.type);
          if (!details.posterUrl || !details.intro) {
            skippedCount += 1;
            continue;
          }

          if (!existingByTmdb && details.imdbId) {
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

          if (existingByTmdb && existingByTmdb.isUpcoming) {
            // Graduate Upcoming title -> Released & notify waiting users!
            const graduatedReview =
              !existingByTmdb.isPersonalReview &&
              !existingByTmdb.foundersCutReview?.trim()
                ? await tryAutoGenerateReview({
                    title: details.title,
                    type: details.type,
                    releaseYear: details.releaseYear,
                    language: details.language,
                    runtime: details.runtime,
                    genres: details.genres,
                    castMembers: details.castMembers,
                    intro: details.intro,
                    foundersCutScore: resolved.score,
                    tmdbId: details.tmdbId,
                    watchProviderNames: details.watchProviders.map((p) => p.name),
                  })
                : null;

            await prisma.title.update({
              where: { id: existingByTmdb.id },
              data: {
                isUpcoming: false,
                status: details.status ?? "Released",
                runtime: details.runtime,
                budget:
                  details.budget !== null ? BigInt(Math.round(details.budget)) : undefined,
                revenue:
                  details.revenue !== null ? BigInt(Math.round(details.revenue)) : undefined,
                imdbScore: details.imdbScore,
                rottenTomatoesScore: details.rottenTomatoesScore,
                metacriticScore: details.metacriticScore,
                foundersCutScore: resolved.score,
                ...(graduatedReview ? { foundersCutReview: graduatedReview } : {}),
                watchProviders:
                  details.watchProviders.length > 0
                    ? (details.watchProviders as unknown as object)
                    : undefined,
              },
            });
            await dispatchReviewLiveNotifications(existingByTmdb.id);
            refreshedCount += 1;
            addedForType += 1;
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
              const providerNames = Array.isArray(existing.watchProviders)
                ? (existing.watchProviders as Array<{ name?: string }>)
                    .map((p) => p.name ?? "")
                    .filter(Boolean)
                : [];
              const syncedReview = await resolveReviewForScoreUpdate({
                existingReview: existing.foundersCutReview,
                isPersonalReview: existing.isPersonalReview,
                oldScore: existing.foundersCutScore,
                newScore: recomputed.snappedScore,
                input: {
                  title: existing.title,
                  type: existing.type as MediaType,
                  releaseYear: existing.releaseYear,
                  language: existing.language,
                  runtime: existing.runtime,
                  genres: existing.genres,
                  castMembers: existing.castMembers,
                  intro: existing.intro,
                  foundersCutScore: recomputed.snappedScore,
                  tmdbId: existing.tmdbId,
                  watchProviderNames: providerNames,
                },
              });
              await prisma.title.update({
                where: { id: existing.id },
                data: {
                  indianExpressScore: item.extractedScore,
                  foundersCutScore: recomputed.snappedScore,
                  ...(syncedReview ? { foundersCutReview: syncedReview } : {}),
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

        const nextScore = recomputed
          ? recomputed.snappedScore
          : t.foundersCutScore;
        const providerNames = Array.isArray(t.watchProviders)
          ? (t.watchProviders as Array<{ name?: string }>)
              .map((p) => p.name ?? "")
              .filter(Boolean)
          : [];
        const syncedReview = await resolveReviewForScoreUpdate({
          existingReview: t.foundersCutReview,
          isPersonalReview: t.isPersonalReview,
          oldScore: t.foundersCutScore,
          newScore: nextScore,
          input: {
            title: t.title,
            type: t.type as MediaType,
            releaseYear: t.releaseYear,
            language: t.language,
            runtime: t.runtime,
            genres: t.genres,
            castMembers: t.castMembers,
            intro: t.intro,
            foundersCutScore: nextScore,
            tmdbId: t.tmdbId,
            watchProviderNames: providerNames,
          },
        });

        await prisma.title.update({
          where: { id: t.id },
          data: {
            imdbScore: nextImdb,
            rottenTomatoesScore: nextRt,
            metacriticScore: nextMeta,
            foundersCutScore: nextScore,
            ...(syncedReview ? { foundersCutReview: syncedReview } : {}),
          },
        });
        refreshedCount += 1;
      }
    }

    // ------------------------------------------------------------------
    // STEP D: Keep Coming Soon fresh for this industry (zero OMDb calls)
    // ------------------------------------------------------------------
    await pullUpcomingForIndustry(industry, 4, 3);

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

/**
 * Dedicated daily Score & Box Office Refresh job (02:00 AM ET):
 * - Tier 1: All active titles released or added in the last 90 days (up to 80/night)
 * - Tier 2: Rotating slice of 30 least-recently-updated older catalog titles
 *
 * Updates box office revenue, budget, status, runtime/seasons, newly linked imdbId,
 * and latest IMDb / Rotten Tomatoes / Metacritic scores.
 * Preserves all manual platform inputs (IGN, TOI, BH, Letterboxd, etc.) and NEVER
 * overwrites a Founder's personal score or written review (isPersonalReview = true).
 */
export async function runCatalogRefresh(
  trigger: "CRON" | "MANUAL" = "CRON"
): Promise<SyncRunOutcome> {
  if (!isTmdbConfigured()) {
    const run = await prisma.syncRun.create({
      data: {
        industry: "REFRESH",
        trigger,
        status: "ERROR",
        errorMessage: "TMDB credentials are not configured.",
        summary: "Skipped refresh: TMDB credentials missing.",
      },
    });
    return {
      id: run.id,
      industry: "REFRESH",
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

    let checkedCount = 0;
  let scoresUpdatedCount = 0;
  let revenueUpdatedCount = 0;
  let metadataUpdatedCount = 0;
  let graduatedCount = 0;
  let unchangedCount = 0;

  try {
    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    const twoDaysAhead = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);

    // Tier 0: Upcoming titles whose release date has arrived (or within 2 days)
    const dueUpcoming = await prisma.title.findMany({
      where: {
        isUpcoming: true,
        releaseDate: { lte: twoDaysAhead },
        OR: [{ tmdbId: { not: null } }, { imdbId: { not: null } }],
      },
      orderBy: { releaseDate: "asc" },
      take: 25,
    });

    // Tier 1: Active released titles from last 90 days
    const activeTitles = await prisma.title.findMany({
      where: {
        isUpcoming: false,
        AND: [
          { OR: [{ tmdbId: { not: null } }, { imdbId: { not: null } }] },
          {
            OR: [
              { releaseDate: { gte: ninetyDaysAgo } },
              { createdAt: { gte: ninetyDaysAgo } },
            ],
          },
        ],
      },
      orderBy: { updatedAt: "asc" },
      take: 70,
    });

    const seenBatchIds = new Set([
      ...dueUpcoming.map((t) => t.id),
      ...activeTitles.map((t) => t.id),
    ]);

    // Tier 2: 30 least-recently-updated older released catalog titles
    const rotatingOlder = await prisma.title.findMany({
      where: {
        isUpcoming: false,
        id: { notIn: Array.from(seenBatchIds) },
        OR: [{ tmdbId: { not: null } }, { imdbId: { not: null } }],
      },
      orderBy: { updatedAt: "asc" },
      take: 30,
    });

    const batch = [...dueUpcoming, ...activeTitles, ...rotatingOlder];

    for (const existing of batch) {
      checkedCount += 1;

      try {
        let freshImdb: number | null = null;
        let freshRt: number | null = null;
        let freshMeta: number | null = null;
        let freshTmdbAvg = 0;
        let freshTmdbVotes = 0;

        let freshRevenue: bigint | null = existing.revenue;
        let freshBudget: bigint | null = existing.budget;
        let freshStatus: string | null = existing.status;
        let freshRuntime: string | null = existing.runtime;
        let freshImdbId: string | null = existing.imdbId;
        let freshTrailerKey: string | null = existing.trailerKey;
        let freshWatchProviders: object | undefined = undefined;

        if (existing.tmdbId !== null) {
          const details = await getTmdbFullDetails(
            existing.tmdbId,
            existing.type as MediaType
          );
          freshImdb = details.imdbScore;
          freshRt = details.rottenTomatoesScore;
          freshMeta = details.metacriticScore;
          freshTmdbAvg = details.tmdbVoteAverage;
          freshTmdbVotes = details.tmdbVoteCount;

          if (details.revenue !== null && details.revenue > 0) {
            freshRevenue = BigInt(Math.round(details.revenue));
          }
          if (details.budget !== null && details.budget > 0) {
            freshBudget = BigInt(Math.round(details.budget));
          }
          if (details.status) {
            freshStatus = details.status;
          }
          if (details.runtime) {
            freshRuntime = details.runtime;
          }
          if (!existing.trailerKey && details.trailerKey) {
            freshTrailerKey = details.trailerKey;
          }
          if (details.watchProviders.length > 0) {
            freshWatchProviders = details.watchProviders as unknown as object;
          }
          if (!existing.imdbId && details.imdbId) {
            const imdbTaken = await prisma.title.findUnique({
              where: { imdbId: details.imdbId },
              select: { id: true },
            });
            if (!imdbTaken) {
              freshImdbId = details.imdbId;
            }
          }
        } else if (existing.imdbId && isOmdbConfigured()) {
          const omdb = await fetchOmdbRatings(existing.imdbId);
          freshImdb = omdb.imdbScore;
          freshRt = omdb.rottenTomatoesScore;
          freshMeta = omdb.metacriticScore;
        }

        // Only replace scores when fresh non-null values arrive (never wipe on transient OMDb glitch)
        const nextImdb = freshImdb ?? existing.imdbScore;
        const nextRt = freshRt ?? existing.rottenTomatoesScore;
        const nextMeta = freshMeta ?? existing.metacriticScore;

        const revenueChanged = freshRevenue !== existing.revenue;
        const metadataChanged =
          freshBudget !== existing.budget ||
          freshStatus !== existing.status ||
          freshRuntime !== existing.runtime ||
          freshImdbId !== existing.imdbId ||
          freshTrailerKey !== existing.trailerKey;

        const rawScoresChanged =
          nextImdb !== existing.imdbScore ||
          nextRt !== existing.rottenTomatoesScore ||
          nextMeta !== existing.metacriticScore;

        let nextFoundersCutScore = existing.foundersCutScore;
        let nextIsUpcoming = existing.isUpcoming;
        let graduatedNow = false;

        // Protect Founder's personal reviews from automatic score changes
        if (!existing.isPersonalReview) {
          const recomputed = computeFoundersCutFromPlatforms({
            imdbScore: nextImdb,
            rottenTomatoesScore: nextRt,
            metacriticScore: nextMeta,
            ignScore: existing.ignScore,
            indianExpressScore: existing.indianExpressScore,
            toiScore: existing.toiScore,
            letterboxdScore: existing.letterboxdScore,
            justWatchScore: existing.justWatchScore,
            traktScore: existing.traktScore,
            bollywoodHungamaScore: existing.bollywoodHungamaScore,
            moctaleScore: existing.moctaleScore,
          });

          if (recomputed) {
            nextFoundersCutScore = recomputed.snappedScore;
            if (existing.isUpcoming) {
              nextIsUpcoming = false;
              graduatedNow = true;
            }
          } else if (freshTmdbAvg > 0 && freshTmdbVotes >= 15) {
            nextFoundersCutScore = snapToSteppedScale(freshTmdbAvg / 2);
            if (existing.isUpcoming) {
              nextIsUpcoming = false;
              graduatedNow = true;
            }
          }
        }

        const foundersCutChanged =
          Math.abs(nextFoundersCutScore - existing.foundersCutScore) > 1e-6;
        const scoreChanged = rawScoresChanged || foundersCutChanged;

        // Keep AI written review aligned on Upcoming graduation OR tier-changing score shift
        const providerList = Array.isArray(freshWatchProviders)
          ? (freshWatchProviders as Array<{ name?: string }>)
              .map((p) => p.name ?? "")
              .filter(Boolean)
          : Array.isArray(existing.watchProviders)
            ? (existing.watchProviders as Array<{ name?: string }>)
                .map((p) => p.name ?? "")
                .filter(Boolean)
            : [];

        const reviewInput: ReviewGenerationInput = {
          title: existing.title,
          type: existing.type as MediaType,
          releaseYear: existing.releaseYear,
          language: existing.language,
          runtime: freshRuntime,
          genres: existing.genres,
          castMembers: existing.castMembers,
          intro: existing.intro,
          foundersCutScore: nextFoundersCutScore,
          tmdbId: existing.tmdbId,
          watchProviderNames: providerList,
        };

        let nextReviewUpdate: string | undefined = undefined;
        if (
          graduatedNow &&
          !existing.isPersonalReview &&
          !existing.foundersCutReview?.trim()
        ) {
          nextReviewUpdate = (await tryAutoGenerateReview(reviewInput)) ?? undefined;
        } else if (!existing.isUpcoming && foundersCutChanged) {
          nextReviewUpdate = await resolveReviewForScoreUpdate({
            existingReview: existing.foundersCutReview,
            isPersonalReview: existing.isPersonalReview,
            oldScore: existing.foundersCutScore,
            newScore: nextFoundersCutScore,
            input: reviewInput,
          });
        }

        // Always update updatedAt so Tier 2 rotates cleanly across the entire catalog
        await prisma.title.update({
          where: { id: existing.id },
          data: {
            imdbId: freshImdbId,
            revenue: freshRevenue,
            budget: freshBudget,
            status: freshStatus,
            runtime: freshRuntime,
            trailerKey: freshTrailerKey,
            ...(freshWatchProviders ? { watchProviders: freshWatchProviders } : {}),
            isUpcoming: nextIsUpcoming,
            imdbScore: nextImdb,
            rottenTomatoesScore: nextRt,
            metacriticScore: nextMeta,
            foundersCutScore: nextFoundersCutScore,
            ...(nextReviewUpdate ? { foundersCutReview: nextReviewUpdate } : {}),
            updatedAt: new Date(),
          },
        });

        if (graduatedNow) {
          await dispatchReviewLiveNotifications(existing.id);
          graduatedCount += 1;
        }

        if (scoreChanged) scoresUpdatedCount += 1;
        if (revenueChanged) revenueUpdatedCount += 1;
        if (metadataChanged && !revenueChanged) metadataUpdatedCount += 1;
        if (!scoreChanged && !revenueChanged && !metadataChanged && !graduatedNow) {
          unchangedCount += 1;
        }
      } catch {
        // Continue batch cleanly if a single TMDB/OMDb lookup fails
        unchangedCount += 1;
      }
    }

    const totalUpdated =
      scoresUpdatedCount + revenueUpdatedCount + metadataUpdatedCount + graduatedCount;
    const summary = `REFRESH: checked ${checkedCount} titles — ${scoresUpdatedCount} scores, ${revenueUpdatedCount} revenue, ${graduatedCount} upcoming graduated, ${metadataUpdatedCount} facts updated.`;

    const run = await prisma.syncRun.create({
      data: {
        industry: "REFRESH",
        trigger,
        status: "SUCCESS",
        importedCount: 0,
        refreshedCount: totalUpdated,
        rssMatchedCount: 0,
        skippedCount: unchangedCount,
        summary,
      },
    });

    return {
      id: run.id,
      industry: "REFRESH",
      trigger,
      status: "SUCCESS",
      importedCount: 0,
      refreshedCount: totalUpdated,
      rssMatchedCount: 0,
      skippedCount: unchangedCount,
      importedTitles: [],
      summary,
      errorMessage: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown refresh error";
    const run = await prisma.syncRun.create({
      data: {
        industry: "REFRESH",
        trigger,
        status: "ERROR",
        importedCount: 0,
        refreshedCount: scoresUpdatedCount + revenueUpdatedCount,
        rssMatchedCount: 0,
        skippedCount: unchangedCount,
        summary: `REFRESH failed: ${message.slice(0, 180)}`,
        errorMessage: message,
      },
    });
    return {
      id: run.id,
      industry: "REFRESH",
      trigger,
      status: "ERROR",
      importedCount: 0,
      refreshedCount: scoresUpdatedCount + revenueUpdatedCount,
      rssMatchedCount: 0,
      skippedCount: unchangedCount,
      importedTitles: [],
      summary: run.summary || "",
      errorMessage: message,
    };
  }
}

async function pullUpcomingForIndustry(
  industry: IndustryBucket,
  maxMovies: number,
  maxSeries: number
): Promise<{
  added: Array<{ title: string; type: MediaType; score: number }>;
  skipped: number;
}> {
  const added: Array<{ title: string; type: MediaType; score: number }> = [];
  let skipped = 0;

  const quotas: Array<{ type: MediaType; maxNew: number }> = [
    { type: "MOVIE", maxNew: maxMovies },
    { type: "TV_SERIES", maxNew: maxSeries },
  ];

  for (const quota of quotas) {
    let addedForType = 0;
    for (let page = 1; page <= 2 && addedForType < quota.maxNew; page++) {
      const discovery = await discoverTmdbUpcoming({
        type: quota.type,
        industry,
        monthsAhead: 6,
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
          skipped += 1;
          continue;
        }

        // Skip OMDb completely while unreleased — zero OMDb quota used!
        const details = await getTmdbFullDetails(candidate.id, quota.type, {
          skipOmdb: true,
        });
        if (!details.posterUrl || !details.intro || !details.releaseDate) {
          skipped += 1;
          continue;
        }

        if (details.imdbId) {
          const existingByImdb = await prisma.title.findUnique({
            where: { imdbId: details.imdbId },
            select: { id: true },
          });
          if (existingByImdb) {
            skipped += 1;
            continue;
          }
        }

        await createTitleFromDetails({
          details,
          foundersCutScore: 0,
          isUpcoming: true,
        });

        addedForType += 1;
        added.push({ title: details.title, type: quota.type, score: 0 });
      }

      if (page >= discovery.totalPages) break;
    }
  }

  return { added, skipped };
}

/**
 * Pulls Upcoming Movies & TV Series (next 6 months) across Hollywood, Bollywood,
 * and Others so the Coming Soon rows stay populated immediately.
 */
export async function runUpcomingSync(
  trigger: "CRON" | "MANUAL" = "MANUAL"
): Promise<SyncRunOutcome> {
  if (!isTmdbConfigured()) {
    const run = await prisma.syncRun.create({
      data: {
        industry: "UPCOMING",
        trigger,
        status: "ERROR",
        errorMessage: "TMDB credentials are not configured.",
        summary: "Skipped upcoming pull: TMDB credentials missing.",
      },
    });
    return {
      id: run.id,
      industry: "UPCOMING",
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

  try {
    const [holly, bolly, others] = await Promise.all([
      pullUpcomingForIndustry("HOLLYWOOD", 8, 6),
      pullUpcomingForIndustry("BOLLYWOOD", 6, 4),
      pullUpcomingForIndustry("OTHERS", 4, 4),
    ]);

    const importedTitles = [...holly.added, ...bolly.added, ...others.added];
    const skippedCount = holly.skipped + bolly.skipped + others.skipped;
    const summary = `UPCOMING: +${importedTitles.length} coming soon titles added (Hollywood: ${holly.added.length}, Bollywood: ${bolly.added.length}, Others: ${others.added.length}), ${skippedCount} skipped.`;

    const run = await prisma.syncRun.create({
      data: {
        industry: "UPCOMING",
        trigger,
        status: "SUCCESS",
        importedCount: importedTitles.length,
        refreshedCount: 0,
        rssMatchedCount: 0,
        skippedCount,
        summary,
      },
    });

    return {
      id: run.id,
      industry: "UPCOMING",
      trigger,
      status: "SUCCESS",
      importedCount: importedTitles.length,
      refreshedCount: 0,
      rssMatchedCount: 0,
      skippedCount,
      importedTitles,
      summary,
      errorMessage: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown upcoming error";
    const run = await prisma.syncRun.create({
      data: {
        industry: "UPCOMING",
        trigger,
        status: "ERROR",
        summary: `UPCOMING failed: ${message.slice(0, 180)}`,
        errorMessage: message,
      },
    });
    return {
      id: run.id,
      industry: "UPCOMING",
      trigger,
      status: "ERROR",
      importedCount: 0,
      refreshedCount: 0,
      rssMatchedCount: 0,
      skippedCount: 0,
      importedTitles: [],
      summary: run.summary || "",
      errorMessage: message,
    };
  }
}
