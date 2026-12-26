import type { SeasonGuideItem } from "./mdblist";
import { formatScore, getVerdict, snapToSteppedScale } from "./scoring";

function syncSeasonFinalCall(
  review: string | null | undefined,
  score: number | null | undefined,
  isPersonalReview?: boolean
): string | null {
  if (!review?.trim()) return null;
  if (isPersonalReview || !score || score <= 0) return review;
  const scoreStr = formatScore(score);
  const verdict = getVerdict(score, "TV_SERIES");
  const expected = `• Final Call: ${scoreStr} / 5 — ${verdict.message}`;
  if (/^•\s*Final Call:.*$/im.test(review)) {
    return review.replace(/^•\s*Final Call:.*$/im, expected);
  }
  return review;
}

/**
 * Returns true if a season has NOT aired yet:
 * - No airDate at all (announced/renewed seasons on TMDB like "Season 2" with air_date: null)
 * - Or airDate is in the future (> today)
 */
export function isSeasonUpcoming(airDate: string | null | undefined): boolean {
  if (!airDate || !/^\d{4}-\d{2}-\d{2}$/.test(airDate)) return true;
  const todayIso = new Date().toISOString().slice(0, 10);
  return airDate > todayIso;
}

/**
 * Returns true ONLY if a season has genuinely premiered and is eligible for an AI season review.
 */
export function isSeasonEligibleForReview(season: {
  airDate: string | null | undefined;
  episodeCount?: number | null;
  score?: number | null;
  isPersonalReview?: boolean;
}): boolean {
  if (season.isPersonalReview) return false;
  if (isSeasonUpcoming(season.airDate)) return false;
  if (season.episodeCount !== undefined && season.episodeCount !== null && season.episodeCount <= 0) {
    return false;
  }
  return true;
}

/**
 * Returns true if a season premiered within the last 21 days (and is not upcoming).
 */
export function isSeasonBrandNew(airDate: string | null | undefined): boolean {
  if (!airDate || !/^\d{4}-\d{2}-\d{2}$/.test(airDate)) return false;
  if (isSeasonUpcoming(airDate)) return false;
  const now = new Date();
  const minDate = new Date();
  minDate.setUTCDate(now.getUTCDate() - 21);
  return airDate >= minDate.toISOString().slice(0, 10);
}

/**
 * Normalizes any raw JSON stored in Prisma `Title.seasons` into clean SeasonGuideItem[].
 */
export function parseStoredSeasons(raw: unknown): SeasonGuideItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === "object")
    )
    .map((item): SeasonGuideItem => {
      const seasonNumber = Number(item.seasonNumber ?? 0);
      const ep =
        item.episodeCount !== null && item.episodeCount !== undefined
          ? Number(item.episodeCount)
          : null;
      const rawDate = item.airDate ? String(item.airDate).trim().slice(0, 10) : "";
      const rawScore =
        item.score !== null && item.score !== undefined && item.score !== ""
          ? Number(item.score)
          : null;
      const rawTmdbVote =
        item.tmdbVoteAverage !== null &&
        item.tmdbVoteAverage !== undefined &&
        item.tmdbVoteAverage !== ""
          ? Number(item.tmdbVoteAverage)
          : null;

      const rawCriticScore =
        item.criticScore !== null &&
        item.criticScore !== undefined &&
        item.criticScore !== ""
          ? Number(item.criticScore)
          : null;
      const rawRoomScore =
        item.roomScore !== null &&
        item.roomScore !== undefined &&
        item.roomScore !== ""
          ? Number(item.roomScore)
          : null;
      const rawCriticCount = Number(item.criticReviewCount ?? 0);
      const rawRoomCount = Number(item.roomReviewCount ?? 0);

      return {
        seasonNumber: Number.isFinite(seasonNumber) ? seasonNumber : 0,
        name: String(item.name ?? "").trim() || `Season ${seasonNumber}`,
        episodeCount: ep !== null && Number.isFinite(ep) && ep > 0 ? ep : null,
        airDate: /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null,
        posterUrl: item.posterUrl ? String(item.posterUrl).trim() || null : null,
        overview: item.overview ? String(item.overview).trim() || null : null,
        tmdbVoteAverage:
          rawTmdbVote !== null && Number.isFinite(rawTmdbVote) && rawTmdbVote > 0
            ? rawTmdbVote
            : null,
        score:
          rawScore !== null && Number.isFinite(rawScore) && rawScore > 0
            ? snapToSteppedScale(rawScore)
            : null,
        review: item.review ? String(item.review).trim() || null : null,
        isPersonalReview: Boolean(item.isPersonalReview),
        isManualScore: Boolean(item.isManualScore),
        criticScore:
          rawCriticScore !== null && Number.isFinite(rawCriticScore) && rawCriticScore > 0
            ? snapToSteppedScale(rawCriticScore)
            : null,
        criticReviewCount:
          Number.isFinite(rawCriticCount) && rawCriticCount > 0
            ? Math.floor(rawCriticCount)
            : 0,
        roomScore:
          rawRoomScore !== null && Number.isFinite(rawRoomScore) && rawRoomScore > 0
            ? snapToSteppedScale(rawRoomScore)
            : null,
        roomReviewCount:
          Number.isFinite(rawRoomCount) && rawRoomCount > 0
            ? Math.floor(rawRoomCount)
            : 0,
      };
    })
    .filter((s) => s.seasonNumber > 0)
    .sort((a, b) => a.seasonNumber - b.seasonNumber);
}

/**
 * Counts how many seasons in a list have genuinely aired (not upcoming/TBA).
 */
export function countAiredSeasons(
  seasons: Array<{ airDate: string | null | undefined }>
): number {
  return seasons.filter((s) => !isSeasonUpcoming(s.airDate)).length;
}

/**
 * Calibrates per-season CineMontage scores across ALL TV series (Hollywood, Bollywood, Global):
 * 1. Always preserves existing manual scores, personal reviews, and generated reviews.
 * 2. Upcoming seasons (> today or TBA) stay unrated (`score: null`) unless manually overridden.
 * 3. Single-aired-season shows mirror `seriesFoundersCutScore` AND (when provided) mirror
 *    `seriesFoundersCutReview` onto Season 1 so Hero and Season 1 never contradict each other
 *    (and avoids duplicate Gemini calls).
 * 4. Multi-season shows anchor around `seriesFoundersCutScore` and apply each season's relative
 *    TMDB rating delta (damped + capped to ±1.0) snapped onto the CineMontage stepped scale.
 * 5. Aired seasons without TMDB per-season votes yet fall back to `seriesFoundersCutScore`
 *    and auto-upgrade to distinct per-season scores once TMDB votes arrive.
 */
export function calibrateSeasonsForSeries(params: {
  incomingSeasons: SeasonGuideItem[];
  existingSeasons?: unknown;
  seriesFoundersCutScore: number;
  seriesFoundersCutReview?: string | null;
  seriesTmdbVoteAverage?: number | null;
  isSeriesUpcoming?: boolean;
}): SeasonGuideItem[] {
  const {
    incomingSeasons,
    existingSeasons,
    seriesFoundersCutScore,
    seriesFoundersCutReview = null,
    seriesTmdbVoteAverage = null,
    isSeriesUpcoming = false,
  } = params;

  const existingList = parseStoredSeasons(existingSeasons);
  const existingMap = new Map<number, SeasonGuideItem>();
  for (const s of existingList) {
    existingMap.set(s.seasonNumber, s);
  }

  // Merge incoming TMDB/MDBList metadata with existing persisted reviews & manual overrides
  const merged: SeasonGuideItem[] = incomingSeasons
    .filter((s) => s.seasonNumber > 0)
    .map((inc) => {
      const prev = existingMap.get(inc.seasonNumber);
      return {
        seasonNumber: inc.seasonNumber,
        name: inc.name || prev?.name || `Season ${inc.seasonNumber}`,
        episodeCount: inc.episodeCount ?? prev?.episodeCount ?? null,
        airDate: inc.airDate ?? prev?.airDate ?? null,
        posterUrl: inc.posterUrl ?? prev?.posterUrl ?? null,
        overview: inc.overview?.trim() || prev?.overview || null,
        tmdbVoteAverage: inc.tmdbVoteAverage ?? prev?.tmdbVoteAverage ?? null,
        score: prev?.isManualScore ? prev.score ?? null : inc.score ?? prev?.score ?? null,
        review: prev?.review ?? inc.review ?? null,
        isPersonalReview: Boolean(prev?.isPersonalReview ?? inc.isPersonalReview),
        isManualScore: Boolean(prev?.isManualScore ?? inc.isManualScore),
        criticScore: prev?.criticScore ?? inc.criticScore ?? null,
        criticReviewCount: prev?.criticReviewCount ?? inc.criticReviewCount ?? 0,
        roomScore: prev?.roomScore ?? inc.roomScore ?? null,
        roomReviewCount: prev?.roomReviewCount ?? inc.roomReviewCount ?? 0,
      };
    })
    .sort((a, b) => a.seasonNumber - b.seasonNumber);

  if (merged.length === 0) return [];

  if (isSeriesUpcoming || seriesFoundersCutScore <= 0) {
    return merged.map((s) => ({
      ...s,
      score: s.isManualScore ? s.score ?? null : null,
    }));
  }

  const airedSeasons = merged.filter((s) => !isSeasonUpcoming(s.airDate));

  // Compute anchor TMDB vote across aired seasons that actually have ratings
  const ratedVotes = airedSeasons
    .map((s) => s.tmdbVoteAverage)
    .filter((v): v is number => typeof v === "number" && v > 0);

  const anchorVote =
    ratedVotes.length > 0
      ? ratedVotes.reduce((sum, v) => sum + v, 0) / ratedVotes.length
      : seriesTmdbVoteAverage && seriesTmdbVoteAverage > 0
        ? seriesTmdbVoteAverage
        : null;

  return merged.map((season) => {
    // Founder's manual score is always respected
    if (season.isManualScore && season.score !== null && season.score !== undefined) {
      return {
        ...season,
        score: snapToSteppedScale(season.score),
      };
    }

    // Upcoming / announced (unreleased) season ALWAYS stays unrated & never keeps an AI review
    if (isSeasonUpcoming(season.airDate)) {
      return {
        ...season,
        score: null,
        review: season.isPersonalReview ? season.review ?? null : null,
      };
    }

    // Single aired season -> always mirror the main calibrated Founder's Cut score & review
    // (preserves manual season personal review if Founder explicitly wrote a separate one)
    if (airedSeasons.length === 1) {
      const nextScore = snapToSteppedScale(seriesFoundersCutScore);
      const mirroredReview =
        !season.isPersonalReview && seriesFoundersCutReview?.trim()
          ? syncSeasonFinalCall(seriesFoundersCutReview.trim(), nextScore, false)
          : syncSeasonFinalCall(season.review, nextScore, season.isPersonalReview);
      return {
        ...season,
        score: nextScore,
        review: mirroredReview,
      };
    }

    // Multi-season show: apply relative TMDB delta anchored to seriesFoundersCutScore
    if (
      typeof season.tmdbVoteAverage === "number" &&
      season.tmdbVoteAverage > 0 &&
      anchorVote !== null
    ) {
      const rawDeltaFiveScale = ((season.tmdbVoteAverage - anchorVote) / 10) * 5 * 0.85;
      const clampedDelta = Math.max(-1.0, Math.min(1.0, rawDeltaFiveScale));
      const calibrated = Math.max(
        1.0,
        Math.min(5.0, seriesFoundersCutScore + clampedDelta)
      );
      const nextScore = snapToSteppedScale(calibrated);
      return {
        ...season,
        score: nextScore,
        review: syncSeasonFinalCall(season.review, nextScore, season.isPersonalReview),
      };
    }

    // Season has aired but TMDB has no per-season votes yet (common on Indian OTT / brand-new drops):
    // mirror the series's calibrated Founder's Cut score so aired seasons always match their written review,
    // while still auto-upgrading to distinct per-season scores once TMDB season votes arrive.
    const fallbackScore = snapToSteppedScale(seriesFoundersCutScore);
    return {
      ...season,
      score: fallbackScore,
      review: syncSeasonFinalCall(season.review, fallbackScore, season.isPersonalReview),
    };
  });
}
