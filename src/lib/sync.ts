import { prisma } from "./prisma";
import {
  discoverTmdbRecentWindow,
  discoverTmdbUpcoming,
  fetchNowPlayingByRegions,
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
  generateSeasonReviewsWithGemini,
  isGeminiConfigured,
  syncVerdictLineInReview,
  type ReviewGenerationInput,
} from "./aiReview";
import {
  calibrateSeasonsForSeries,
  isSeasonUpcoming,
  parseStoredSeasons,
} from "./seasons";
import type { SeasonGuideItem } from "./mdblist";
import {
  computeFoundersCutFromPlatforms,
  getVerdict,
  snapToSteppedScale,
  type MediaType,
  type PlatformScoresInput,
} from "./scoring";
import { slugifyTitle } from "./slug";
import { attachPendingCriticImportsForTitle } from "./criticImporter";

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

/**
 * Filters out live pro-wrestling / weekly sports broadcasts & non-scripted TV noise
 * (e.g. AEW Dynamite, WWE Raw/SmackDown/NXT, UFC Fight Night, Talk/News/Soap/Reality)
 * while preserving all real scripted shows — including multi-season dramas/comedies/anime.
 */
const NON_SCRIPTED_TV_GENRE_NAMES = new Set([
  "talk",
  "news",
  "soap",
  "reality",
]);

const LIVE_WRESTLING_OR_SPORTS_REGEX =
  /\b(all elite wrestling|aew\s+(dynamite|collision|rampage)|wwe\s+(raw|monday night raw|smackdown|friday night smackdown|nxt|main event|speed)|tna\s+impact|impact wrestling|njpw|ring of honor|ufc\s+fight\s+night)\b/i;

function isNonScriptedOrWrestlingBroadcast(
  type: MediaType,
  title: string,
  genres: string[]
): boolean {
  if (type !== "TV_SERIES") return false;
  if (LIVE_WRESTLING_OR_SPORTS_REGEX.test(title)) return true;
  if (genres.some((g) => NON_SCRIPTED_TV_GENRE_NAMES.has(g.trim().toLowerCase()))) {
    return true;
  }
  return false;
}

/**
 * Current UTC/GMT calendar date in YYYY-MM-DD format.
 * Automated batch jobs NEVER unlock Founder's Cut or The Room before releaseDate <= todayGMT.
 * (Approved Critics remain unlocked early, and Admin manual overrides are always respected.)
 */
function getTodayGmtIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function toIsoDateOnly(d: Date | string | null | undefined): string | null {
  if (!d) return null;
  if (typeof d === "string") {
    const trimmed = d.trim().slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
  }
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function isReleasedByGmt(d: Date | string | null | undefined): boolean {
  const iso = toIsoDateOnly(d);
  if (!iso) return false;
  return iso <= getTodayGmtIso();
}

/**
 * For movies, returns TMDB's releaseDate.
 * For returning TV series (e.g., Emily in Paris dropping a new season in 2026),
 * prefers the newest ALREADY-AIRED season's airDate (<= today UTC) so an unreleased
 * upcoming season never prematurely bumps the scored show to #1 in "Latest Releases".
 */
function resolveEffectiveReleaseDate(details: TmdbFullDetails): Date | null {
  const baseDate = details.releaseDate
    ? new Date(`${details.releaseDate}T00:00:00Z`)
    : null;
  if (details.type !== "TV_SERIES" || details.seasons.length === 0) {
    return baseDate;
  }

  const todayIso = getTodayGmtIso();

  const latestAiredSeason = details.seasons
    .map((s) => s.airDate)
    .filter((d): d is string => Boolean(d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= todayIso))
    .sort()
    .pop();

  if (latestAiredSeason) {
    const seasonDate = new Date(`${latestAiredSeason}T00:00:00Z`);
    if (!baseDate || seasonDate.getTime() > baseDate.getTime()) {
      return seasonDate;
    }
  }
  return baseDate;
}

/**
 * Quality gate for automated daily discovery sync of already-released titles.
 * Prevents zero-distribution YouTube/Minecraft/micro-indie projects from entering
 * the catalog automatically, while never blocking Upcoming releases, manual Admin
 * imports, RSS editorial reviews, or Critic Queue imports.
 *
 * Passes if ANY real-distribution or multi-platform rating signal exists:
 *  1. Confirmed in TMDB `now_playing` theaters (`nowPlayingMap.has(tmdbId)`), OR
 *  2. Real box-office revenue (`revenue > 0`), OR
 *  3. Available on at least one real `STREAM` or `RENT` platform, OR
 *  4. Rated across at least 2 external rating platforms (IMDb, RT, Metacritic, Letterboxd, Trakt).
 */
function passesAutoSyncQualityGate(
  details: TmdbFullDetails,
  nowPlayingMap: Map<number, string[]>
): boolean {
  if (details.type === "MOVIE" && nowPlayingMap.has(details.tmdbId)) {
    return true;
  }
  if (typeof details.revenue === "number" && details.revenue > 0) {
    return true;
  }
  const hasRealPlatform = details.watchProviders.some(
    (p) => p.type === "STREAM" || p.type === "RENT"
  );
  if (hasRealPlatform) {
    return true;
  }
  const externalSourceCount = [
    details.imdbScore,
    details.rottenTomatoesScore,
    details.metacriticScore,
    details.letterboxdScore,
    details.traktScore,
  ].filter((v) => typeof v === "number").length;

  return externalSourceCount >= 2;
}

async function createTitleFromDetails(params: {
  details: TmdbFullDetails;
  extraScores?: Partial<PlatformScoresInput>;
  foundersCutScore: number;
  isUpcoming?: boolean;
}) {
  const { details, extraScores, foundersCutScore } = params;
  // Universal invariant: any title whose release date is still in the future (UTC)
  // MUST be stored as Coming Soon (isUpcoming = true, hasFoundersCut = false, score = 0)
  // so only Approved Critics can review early while Founder's Cut & The Room stay locked!
  const effectiveReleaseDate = resolveEffectiveReleaseDate(details);
  const isUpcoming =
    Boolean(params.isUpcoming) || !isReleasedByGmt(effectiveReleaseDate);
  const effectiveFoundersScore = isUpcoming ? 0 : foundersCutScore;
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
        foundersCutScore: effectiveFoundersScore,
        tmdbId: details.tmdbId,
        watchProviderNames: details.watchProviders.map((p) => p.name),
      })
    : null;

  // Calibrate per-season scores for TV Series & auto-generate season reviews in 1 Gemini call
  // Single-aired-season series mirror the main Founder's Cut review directly (zero extra Gemini call!)
  let calibratedSeasons: SeasonGuideItem[] = [];
  if (details.type === "TV_SERIES" && details.seasons.length > 0) {
    calibratedSeasons = calibrateSeasonsForSeries({
      incomingSeasons: details.seasons,
      seriesFoundersCutScore: foundersCutScore,
      seriesFoundersCutReview: autoReview,
      seriesTmdbVoteAverage: details.tmdbVoteAverage,
      isSeriesUpcoming: isUpcoming,
    });

    if (!isUpcoming && isGeminiConfigured()) {
      const airedTargets = calibratedSeasons.filter(
        (s) =>
          !isSeasonUpcoming(s.airDate) &&
          !s.isPersonalReview &&
          !s.review?.trim()
      );
      if (airedTargets.length > 0) {
        try {
          const seasonRes = await generateSeasonReviewsWithGemini({
            title: details.title,
            releaseYear: details.releaseYear,
            language: details.language,
            genres: details.genres,
            castMembers: details.castMembers,
            networkOrStudio: details.networkOrStudio,
            intro: details.intro,
            seriesFoundersCutScore: foundersCutScore,
            tmdbId: details.tmdbId,
            seasons: airedTargets.map((s) => ({
              seasonNumber: s.seasonNumber,
              name: s.name,
              episodeCount: s.episodeCount,
              airDate: s.airDate,
              overview: s.overview ?? null,
              score: s.score ?? null,
            })),
          });
          calibratedSeasons = calibratedSeasons.map((s) =>
            seasonRes.reviewsBySeason[s.seasonNumber]
              ? { ...s, review: seasonRes.reviewsBySeason[s.seasonNumber] }
              : s
          );
        } catch (err) {
          console.warn(
            `[AutoSeasonReviews] Skipped for "${details.title}":`,
            err instanceof Error ? err.message : err
          );
        }
      }
    }
  }

  const created = await prisma.title.create({
    data: {
      slug,
      tmdbId: details.tmdbId,
      imdbId: details.imdbId,
      title: details.title,
      type: details.type,
      releaseYear: details.releaseYear,
      releaseDate: resolveEffectiveReleaseDate(details),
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
      hasFoundersCut: !isUpcoming,
      foundersCutScore: effectiveFoundersScore,
      foundersCutReview: autoReview,
      imdbScore: isUpcoming ? null : details.imdbScore,
      rottenTomatoesScore: isUpcoming ? null : details.rottenTomatoesScore,
      metacriticScore: isUpcoming ? null : details.metacriticScore,
      letterboxdScore: isUpcoming ? null : details.letterboxdScore,
      traktScore: isUpcoming ? null : details.traktScore,
      indianExpressScore: isUpcoming
        ? null
        : extraScores?.indianExpressScore ?? null,
    },
  });

  // Auto-attach any waiting Approved Critic reviews queued for this title!
  await attachPendingCriticImportsForTitle(created);
  return created;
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
      industry === "HOLLYWOOD" ? 10 : industry === "BOLLYWOOD" ? 3 : 6;

    // ------------------------------------------------------------------
    // STEP A: Rolling 21-Day New & Returning Releases (Movies + TV Series)
    // ------------------------------------------------------------------
    const nowPlayingMap = await fetchNowPlayingByRegions();
    const quotas: Array<{ type: MediaType; maxNew: number }> = [
      { type: "MOVIE", maxNew: 14 },
      { type: "TV_SERIES", maxNew: 10 },
    ];

    for (const quota of quotas) {
      let addedForType = 0;
      for (let page = 1; page <= 2 && addedForType < quota.maxNew; page++) {
        const discovery = await discoverTmdbRecentWindow({
          daysBack: 21,
          daysAhead: 0, // Strictly <= today GMT (never unlock Founder's Cut or The Room early!)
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
          if (
            !details.posterUrl ||
            !details.intro ||
            isNonScriptedOrWrestlingBroadcast(quota.type, details.title, details.genres)
          ) {
            skippedCount += 1;
            continue;
          }

          // Strict GMT release-date lock: never auto-publish or graduate before releaseDate <= todayGMT
          const effectiveRelease = resolveEffectiveReleaseDate(details);
          if (!isReleasedByGmt(effectiveRelease)) {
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
              letterboxdScore: details.letterboxdScore,
              traktScore: details.traktScore,
            },
            tmdbVoteAverage: details.tmdbVoteAverage,
            tmdbVoteCount: details.tmdbVoteCount,
            minTmdbFallbackVotes: minFallbackVotes,
          });

          if (!resolved) {
            skippedCount += 1;
            continue;
          }

          if (!existingByTmdb && !passesAutoSyncQualityGate(details, nowPlayingMap)) {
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
                tagline: details.tagline ?? undefined,
                certification: details.certification ?? undefined,
                directorOrCreator: details.directorOrCreator ?? undefined,
                networkOrStudio: details.networkOrStudio ?? undefined,
                digitalReleaseDate: details.digitalReleaseDate
                  ? new Date(`${details.digitalReleaseDate}T00:00:00Z`)
                  : undefined,
                seasons:
                  details.seasons.length > 0
                    ? (details.seasons as unknown as object)
                    : undefined,
                castDetails:
                  details.castDetails.length > 0
                    ? (details.castDetails as unknown as object)
                    : undefined,
                budget:
                  details.budget !== null ? BigInt(Math.round(details.budget)) : undefined,
                revenue:
                  details.revenue !== null ? BigInt(Math.round(details.revenue)) : undefined,
                imdbScore: details.imdbScore,
                rottenTomatoesScore: details.rottenTomatoesScore,
                metacriticScore: details.metacriticScore,
                letterboxdScore: details.letterboxdScore,
                traktScore: details.traktScore,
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

        // If already in DB and Indian Express gave a new /5 score, update released non-personal titles ONLY
        // (never leak Founder's Cut scores/reviews early onto isUpcoming titles before GMT release date!)
        if (existing) {
          if (
            !existing.isUpcoming &&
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
        if (
          !details.posterUrl ||
          !details.intro ||
          isNonScriptedOrWrestlingBroadcast(bestHit.type, details.title, details.genres)
        ) continue;
        if (!titleMatchesIndustry(details, industry)) continue;

        if (details.imdbId) {
          const dupByImdb = await prisma.title.findUnique({
            where: { imdbId: details.imdbId },
            select: { id: true },
          });
          if (dupByImdb) continue;
        }

        // Strict GMT release-date lock on early press-embargo RSS reviews (IGN / IE / BH):
        // If releaseDate > todayGMT, import strictly as Coming Soon (isUpcoming = true, score = 0, no AI review)
        // so Approved Critics can review early while Founder's Cut & The Room stay locked until release day!
        const rssEffectiveRelease = resolveEffectiveReleaseDate(details);
        if (!isReleasedByGmt(rssEffectiveRelease)) {
          if (rssEffectiveRelease) {
            await createTitleFromDetails({
              details,
              foundersCutScore: 0,
              isUpcoming: true,
            });
            importedCount += 1;
            rssMatchedCount += 1;
            importedTitles.push({
              title: details.title,
              type: details.type,
              score: 0,
            });
          }
          continue;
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
          isUpcoming: false,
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
    // STEP D: Keep Coming Soon fresh (next 60 days) for this industry
    // ------------------------------------------------------------------
    await pullUpcomingForIndustry(industry, 6, 5);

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
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const todayGmtIso = getTodayGmtIso();
    const todayGmtEnd = new Date(`${todayGmtIso}T23:59:59.999Z`);

    // Tier 00: Refresh live "Now Playing in Theaters" flags via TMDB (7 free calls/day)
    await syncNowPlayingTheaters().catch((err) => {
      console.warn("syncNowPlayingTheaters warning:", err);
    });

    // Tier 0: Upcoming titles whose release date has arrived (strictly releaseDate <= today GMT — never early!)
    const dueUpcoming = await prisma.title.findMany({
      where: {
        isUpcoming: true,
        releaseDate: { lte: todayGmtEnd },
        OR: [{ tmdbId: { not: null } }, { imdbId: { not: null } }],
      },
      orderBy: { releaseDate: "asc" },
      take: 25,
    });

    // Tier 1: Active newly released titles from the last 30 days only
    // (preserves MDBList free-tier quota by leaving older catalog & critic-backfilled titles cached)
    const activeTitles = await prisma.title.findMany({
      where: {
        isUpcoming: false,
        releaseDate: { gte: thirtyDaysAgo },
        OR: [{ tmdbId: { not: null } }, { imdbId: { not: null } }],
      },
      orderBy: { updatedAt: "asc" },
      take: 60,
    });

    const batch = [...dueUpcoming, ...activeTitles];

    for (const existing of batch) {
      checkedCount += 1;

      try {
        let freshImdb: number | null = null;
        let freshRt: number | null = null;
        let freshMeta: number | null = null;
        let freshLetterboxd: number | null = null;
        let freshTrakt: number | null = null;
        let freshTmdbAvg = 0;
        let freshTmdbVotes = 0;

        let freshRevenue: bigint | null = existing.revenue;
        let freshBudget: bigint | null = existing.budget;
        let freshStatus: string | null = existing.status;
        let freshRuntime: string | null = existing.runtime;
        let freshImdbId: string | null = existing.imdbId;
        let freshTrailerKey: string | null = existing.trailerKey;
        let freshTagline: string | null = existing.tagline;
        let freshCertification: string | null = existing.certification;
        let freshDirectorOrCreator: string | null = existing.directorOrCreator;
        let freshNetworkOrStudio: string | null = existing.networkOrStudio;
        let freshDigitalReleaseDate: Date | null = existing.digitalReleaseDate;
        let freshEffectiveReleaseDate: Date | null = existing.releaseDate;
        let freshIncomingSeasons: SeasonGuideItem[] = [];
        let freshCastDetails: object | undefined = undefined;
        let freshWatchProviders: object | undefined = undefined;

        if (existing.tmdbId !== null) {
          const details = await getTmdbFullDetails(
            existing.tmdbId,
            existing.type as MediaType
          );
          freshImdb = details.imdbScore;
          freshRt = details.rottenTomatoesScore;
          freshMeta = details.metacriticScore;
          freshLetterboxd = details.letterboxdScore;
          freshTrakt = details.traktScore;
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
          if (details.tagline) freshTagline = details.tagline;
          if (details.certification) freshCertification = details.certification;
          if (details.directorOrCreator) {
            freshDirectorOrCreator = details.directorOrCreator;
          }
          if (details.networkOrStudio) {
            freshNetworkOrStudio = details.networkOrStudio;
          }
          if (details.digitalReleaseDate) {
            freshDigitalReleaseDate = new Date(
              `${details.digitalReleaseDate}T00:00:00Z`
            );
          }
          if (details.seasons.length > 0) {
            freshIncomingSeasons = details.seasons;
            const candidateRelease = resolveEffectiveReleaseDate(details);
            if (
              candidateRelease &&
              (!existing.releaseDate ||
                candidateRelease.getTime() > existing.releaseDate.getTime())
            ) {
              freshEffectiveReleaseDate = candidateRelease;
            }
          }
          if (details.castDetails.length > 0) {
            freshCastDetails = details.castDetails as unknown as object;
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

        // Only replace scores when fresh non-null values arrive (never wipe on transient glitch)
        const nextImdb = freshImdb ?? existing.imdbScore;
        const nextRt = freshRt ?? existing.rottenTomatoesScore;
        const nextMeta = freshMeta ?? existing.metacriticScore;
        const nextLetterboxd = freshLetterboxd ?? existing.letterboxdScore;
        const nextTrakt = freshTrakt ?? existing.traktScore;

        const revenueChanged = freshRevenue !== existing.revenue;
        const metadataChanged =
          freshBudget !== existing.budget ||
          freshStatus !== existing.status ||
          freshRuntime !== existing.runtime ||
          freshImdbId !== existing.imdbId ||
          freshTrailerKey !== existing.trailerKey ||
          freshTagline !== existing.tagline ||
          freshCertification !== existing.certification ||
          freshDirectorOrCreator !== existing.directorOrCreator ||
          freshNetworkOrStudio !== existing.networkOrStudio;

        const rawScoresChanged =
          nextImdb !== existing.imdbScore ||
          nextRt !== existing.rottenTomatoesScore ||
          nextMeta !== existing.metacriticScore ||
          nextLetterboxd !== existing.letterboxdScore ||
          nextTrakt !== existing.traktScore;

        let nextFoundersCutScore = existing.foundersCutScore;
        let nextIsUpcoming = existing.isUpcoming;
        let graduatedNow = false;

        // Protect Founder's personal reviews & manual overrides from automatic score changes,
        // and NEVER graduate an upcoming title before releaseDate <= today GMT!
        const canGraduateByGmt = isReleasedByGmt(freshEffectiveReleaseDate);
        if (!existing.isPersonalReview && (!existing.isUpcoming || canGraduateByGmt)) {
          const recomputed = computeFoundersCutFromPlatforms({
            imdbScore: nextImdb,
            rottenTomatoesScore: nextRt,
            metacriticScore: nextMeta,
            ignScore: existing.ignScore,
            indianExpressScore: existing.indianExpressScore,
            toiScore: existing.toiScore,
            letterboxdScore: nextLetterboxd,
            justWatchScore: existing.justWatchScore,
            traktScore: nextTrakt,
            bollywoodHungamaScore: existing.bollywoodHungamaScore,
            moctaleScore: existing.moctaleScore,
          });

          const isIndianLang = INDUSTRY_LANGUAGE_NAMES.BOLLYWOOD.includes(
            existing.language
          );
          const minRefreshVotes = isIndianLang ? 5 : 15;

          if (recomputed) {
            nextFoundersCutScore = recomputed.snappedScore;
            if (existing.isUpcoming && canGraduateByGmt) {
              nextIsUpcoming = false;
              graduatedNow = true;
            }
          } else if (freshTmdbAvg > 0 && freshTmdbVotes >= minRefreshVotes) {
            nextFoundersCutScore = snapToSteppedScale(freshTmdbAvg / 2);
            if (existing.isUpcoming && canGraduateByGmt) {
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

        let newSeasonPremieredNow = false;
        // Calibrate TV Series seasons preserving existing manual scores & personal reviews!
        let freshSeasons: object | undefined = undefined;
        if (existing.type === "TV_SERIES" && freshIncomingSeasons.length > 0) {
          const prevSeasons = parseStoredSeasons(existing.seasons);
          const prevBySeason = new Map(prevSeasons.map((s) => [s.seasonNumber, s]));

          const effectiveMainReview =
            nextReviewUpdate !== undefined
              ? nextReviewUpdate
              : existing.foundersCutReview;

          let calibrated = calibrateSeasonsForSeries({
            incomingSeasons: freshIncomingSeasons,
            existingSeasons: existing.seasons,
            seriesFoundersCutScore: nextFoundersCutScore,
            seriesFoundersCutReview: effectiveMainReview,
            seriesTmdbVoteAverage: freshTmdbAvg > 0 ? freshTmdbAvg : null,
            isSeriesUpcoming: nextIsUpcoming,
          });

          // Detect if a previously upcoming season just premiered so waiting members get alerted!
          for (const s of calibrated) {
            if (!nextIsUpcoming && !isSeasonUpcoming(s.airDate)) {
              const prev = prevBySeason.get(s.seasonNumber);
              if (prev && isSeasonUpcoming(prev.airDate)) {
                newSeasonPremieredNow = true;
              }
            }
          }

          // Sync Final Call line for same-tier season score changes, and collect seasons that
          // need full Gemini generation (new aired season OR tier-shifted auto-generated season!)
          // Note: single-aired-season shows already mirrored effectiveMainReview above (0 extra Gemini calls).
          const airedCalibratedCount = calibrated.filter(
            (s) => !isSeasonUpcoming(s.airDate)
          ).length;
          const mirroredSingleSeason =
            airedCalibratedCount === 1 && Boolean(effectiveMainReview?.trim());

          const seasonsNeedingAiReview: SeasonGuideItem[] = [];
          calibrated = calibrated.map((s) => {
            if (
              nextIsUpcoming ||
              isSeasonUpcoming(s.airDate) ||
              s.isPersonalReview ||
              mirroredSingleSeason
            ) {
              return s;
            }
            const prev = prevBySeason.get(s.seasonNumber);
            const isBrandNewSeason = !prev;
            const hasNoReviewYet = !s.review?.trim();

            if (hasNoReviewYet && (graduatedNow || isBrandNewSeason)) {
              seasonsNeedingAiReview.push(s);
              return s;
            }

            // If an auto-generated season score shifted tiers (e.g. 3.0 -> 4.5), regenerate its review!
            if (
              prev &&
              typeof prev.score === "number" &&
              typeof s.score === "number" &&
              Math.abs(s.score - prev.score) > 1e-6 &&
              s.review?.trim()
            ) {
              const oldTier = getVerdict(prev.score, "TV_SERIES").tier;
              const newTier = getVerdict(s.score, "TV_SERIES").tier;
              if (oldTier !== newTier) {
                seasonsNeedingAiReview.push(s);
                return s;
              }
              return {
                ...s,
                review: syncVerdictLineInReview(s.review, s.score, "TV_SERIES"),
              };
            }

            return s;
          });

          if (seasonsNeedingAiReview.length > 0 && isGeminiConfigured()) {
            try {
              const seasonRes = await generateSeasonReviewsWithGemini({
                title: existing.title,
                releaseYear: existing.releaseYear,
                language: existing.language,
                genres: existing.genres,
                castMembers: existing.castMembers,
                networkOrStudio: freshNetworkOrStudio,
                intro: existing.intro,
                seriesFoundersCutScore: nextFoundersCutScore,
                tmdbId: existing.tmdbId,
                seasons: seasonsNeedingAiReview.map((s) => ({
                  seasonNumber: s.seasonNumber,
                  name: s.name,
                  episodeCount: s.episodeCount,
                  airDate: s.airDate,
                  overview: s.overview ?? null,
                  score: s.score ?? null,
                })),
              });
              calibrated = calibrated.map((s) =>
                seasonRes.reviewsBySeason[s.seasonNumber]
                  ? { ...s, review: seasonRes.reviewsBySeason[s.seasonNumber] }
                  : s
              );
            } catch (err) {
              console.warn(
                `[CatalogRefresh SeasonReviews] Skipped for "${existing.title}":`,
                err instanceof Error ? err.message : err
              );
            }
          }

          freshSeasons = calibrated as unknown as object;
        }

        // Always update updatedAt so Tier 2 rotates cleanly across the entire catalog
        await prisma.title.update({
          where: { id: existing.id },
          data: {
            imdbId: freshImdbId,
            releaseDate: freshEffectiveReleaseDate,
            revenue: freshRevenue,
            budget: freshBudget,
            status: freshStatus,
            runtime: freshRuntime,
            trailerKey: freshTrailerKey,
            tagline: freshTagline,
            certification: freshCertification,
            directorOrCreator: freshDirectorOrCreator,
            networkOrStudio: freshNetworkOrStudio,
            digitalReleaseDate: freshDigitalReleaseDate,
            ...(freshSeasons ? { seasons: freshSeasons } : {}),
            ...(freshCastDetails ? { castDetails: freshCastDetails } : {}),
            ...(freshWatchProviders ? { watchProviders: freshWatchProviders } : {}),
            isUpcoming: nextIsUpcoming,
            imdbScore: nextImdb,
            rottenTomatoesScore: nextRt,
            metacriticScore: nextMeta,
            letterboxdScore: nextLetterboxd,
            traktScore: nextTrakt,
            foundersCutScore: nextFoundersCutScore,
            ...(nextReviewUpdate ? { foundersCutReview: nextReviewUpdate } : {}),
            updatedAt: new Date(),
          },
        });

        if (graduatedNow || newSeasonPremieredNow) {
          await dispatchReviewLiveNotifications(existing.id);
          if (graduatedNow) graduatedCount += 1;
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

  const todayIso = new Date().toISOString().slice(0, 10);
  const cutoff60Iso = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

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
        daysAhead: 60,
        page,
      });

      if (discovery.results.length === 0) break;

      for (const candidate of discovery.results) {
        if (addedForType >= quota.maxNew) break;

        const existingByTmdb = await prisma.title.findFirst({
          where: { tmdbId: candidate.id, type: quota.type },
          select: {
            id: true,
            title: true,
            isUpcoming: true,
            foundersCutScore: true,
            seasons: true,
          },
        });

        // For already-present TV Series with an upcoming new season in the next 60 days,
        // refresh its seasons array so the upcoming season surfaces in Coming Soon!
        if (existingByTmdb) {
          if (quota.type === "TV_SERIES" && !existingByTmdb.isUpcoming) {
            const fresh = await getTmdbFullDetails(candidate.id, "TV_SERIES", {
              skipOmdb: true,
            });
            const hasUpcoming60Season = fresh.seasons.some(
              (s) =>
                s.airDate &&
                s.airDate > todayIso &&
                s.airDate <= cutoff60Iso
            );
            if (hasUpcoming60Season && fresh.seasons.length > 0) {
              const calibrated = calibrateSeasonsForSeries({
                incomingSeasons: fresh.seasons,
                existingSeasons: existingByTmdb.seasons,
                seriesFoundersCutScore: existingByTmdb.foundersCutScore,
                seriesTmdbVoteAverage:
                  fresh.tmdbVoteAverage > 0 ? fresh.tmdbVoteAverage : null,
                isSeriesUpcoming: false,
              });
              await prisma.title.update({
                where: { id: existingByTmdb.id },
                data: { seasons: calibrated as unknown as object },
              });
            }
          }
          skipped += 1;
          continue;
        }

        // First fetch lightweight TMDB metadata (skip OMDb unless it's a returning series)
        let details = await getTmdbFullDetails(candidate.id, quota.type, {
          skipOmdb: true,
        });
        if (
          !details.posterUrl ||
          !details.intro ||
          isNonScriptedOrWrestlingBroadcast(quota.type, details.title, details.genres)
        ) {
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

        // Distinguish brand-new upcoming title vs returning TV series (e.g. 3 Body Problem S2)
        const hasAiredSeason =
          quota.type === "TV_SERIES" &&
          details.seasons.some((s) => s.airDate && s.airDate <= todayIso);
        const hasUpcoming60Season =
          quota.type === "TV_SERIES" &&
          details.seasons.some(
            (s) =>
              s.airDate && s.airDate > todayIso && s.airDate <= cutoff60Iso
          );

        if (quota.type === "TV_SERIES" && hasAiredSeason) {
          // Only import a returning series via upcoming lane if it ACTUALLY has an upcoming
          // season premiering in the next 60 days (not just an ongoing weekly episode!)
          if (!hasUpcoming60Season) {
            skipped += 1;
            continue;
          }
          // Fetch full MDBList/OMDb scores so prior aired seasons get real scores + reviews!
          details = await getTmdbFullDetails(candidate.id, "TV_SERIES");
          const minVotes = industry === "BOLLYWOOD" ? 3 : 10;
          const resolved = resolveScoreOptionA({
            platformScores: {
              imdbScore: details.imdbScore,
              rottenTomatoesScore: details.rottenTomatoesScore,
              metacriticScore: details.metacriticScore,
              letterboxdScore: details.letterboxdScore,
              traktScore: details.traktScore,
            },
            tmdbVoteAverage: details.tmdbVoteAverage,
            tmdbVoteCount: details.tmdbVoteCount,
            minTmdbFallbackVotes: minVotes,
          });
          if (!resolved) {
            skipped += 1;
            continue;
          }
          await createTitleFromDetails({
            details,
            foundersCutScore: resolved.score,
            isUpcoming: false,
          });
          addedForType += 1;
          added.push({
            title: details.title,
            type: quota.type,
            score: resolved.score,
          });
          continue;
        }

        // Standard brand-new upcoming Movie or Season 1 TV Series
        if (!details.releaseDate || details.releaseDate <= todayIso) {
          skipped += 1;
          continue;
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
 * Pulls Upcoming Movies & TV Series (next 60 days — including returning hit seasons
 * like 3 Body Problem Season 2!) across Hollywood, Bollywood, and Others.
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
      pullUpcomingForIndustry("HOLLYWOOD", 10, 8),
      pullUpcomingForIndustry("BOLLYWOOD", 8, 6),
      pullUpcomingForIndustry("OTHERS", 6, 6),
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

/**
 * Syncs live theatrical status (`inTheaters` + `nowPlayingRegions`) for movies in our DB
 * using TMDB's free official `/3/movie/now_playing` endpoint across US, IN, GB, KR, and JP
 * (~7 free TMDB calls total, 0 MDBList/OMDb/Gemini calls).
 */
export async function syncNowPlayingTheaters(): Promise<{
  tmdbActiveCount: number;
  markedInTheaters: number;
  clearedOld: number;
}> {
  if (!isTmdbConfigured()) {
    return { tmdbActiveCount: 0, markedInTheaters: 0, clearedOld: 0 };
  }

  const regionMap = await fetchNowPlayingByRegions();
  if (regionMap.size === 0) {
    return { tmdbActiveCount: 0, markedInTheaters: 0, clearedOld: 0 };
  }

  const activeTmdbIds = Array.from(regionMap.keys());
  const matchingMovies = await prisma.title.findMany({
    where: {
      type: "MOVIE",
      isUpcoming: false,
      tmdbId: { in: activeTmdbIds },
    },
    select: { id: true, tmdbId: true, inTheaters: true, nowPlayingRegions: true },
  });

  let markedInTheaters = 0;
  const activeDbIds: string[] = [];

  for (const movie of matchingMovies) {
    if (!movie.tmdbId) continue;
    const regions = regionMap.get(movie.tmdbId) ?? [];
    activeDbIds.push(movie.id);

    const sameRegions =
      movie.inTheaters &&
      movie.nowPlayingRegions.length === regions.length &&
      regions.every((r) => movie.nowPlayingRegions.includes(r));

    if (!sameRegions) {
      await prisma.title.update({
        where: { id: movie.id },
        data: {
          inTheaters: true,
          nowPlayingRegions: regions,
        },
      });
    }
    markedInTheaters += 1;
  }

  const cleared = await prisma.title.updateMany({
    where: {
      inTheaters: true,
      id: { notIn: activeDbIds },
    },
    data: {
      inTheaters: false,
      nowPlayingRegions: [],
    },
  });

  return {
    tmdbActiveCount: regionMap.size,
    markedInTheaters,
    clearedOld: cleared.count,
  };
}
