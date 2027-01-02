import type { Title, RoomReview } from "@prisma/client";
import {
  getVerdict,
  shouldUseHomeMovieVerdict,
  type MediaType,
  type VerdictInfo,
} from "./scoring";

export interface CastDetailDTO {
  tmdbPersonId?: number | null;
  name: string;
  character: string | null;
  profileUrl: string | null;
}

export interface SeasonGuideDTO {
  seasonNumber: number;
  name: string;
  episodeCount: number | null;
  airDate: string | null;
  posterUrl: string | null;
  overview: string | null;
  score: number | null;
  review: string | null;
  criticScore: number | null;
  criticReviewCount: number;
  roomScore: number | null;
  roomReviewCount: number;
}

export interface AdminSeasonGuideDTO extends SeasonGuideDTO {
  isPersonalReview: boolean;
  isManualScore: boolean;
  tmdbVoteAverage: number | null;
}

export type WatchProviderType = "THEATER" | "STREAM" | "RENT";

export interface WatchProviderDTO {
  name: string;
  logoUrl: string | null;
  type: WatchProviderType;
}

export interface PublicTitleDTO {
  id: string;
  slug: string;
  title: string;
  type: MediaType;
  releaseYear: number;
  releaseDate: string | null;
  runtime: string | null;
  status: string | null;
  language: string;
  tagline: string | null;
  certification: string | null;
  directorOrCreator: string | null;
  networkOrStudio: string | null;
  digitalReleaseDate: string | null;
  seasons: SeasonGuideDTO[];
  budget: number | null;
  revenue: number | null;
  genres: string[];
  castMembers: string[];
  castDetails: CastDetailDTO[];
  intro: string;
  posterUrl: string;
  backdropUrl: string | null;
  trailerKey: string | null;
  watchProviders: WatchProviderDTO[];
  inTheaters: boolean;
  nowPlayingRegions: string[];
  isFeatured: boolean;
  isUpcoming: boolean;
  notifyCount: number;
  hasFoundersCut: boolean;
  foundersCutScore: number;
  foundersCutVerdict: VerdictInfo;
  foundersCutReview: string | null;
  criticScore: number | null;
  criticVerdict: VerdictInfo | null;
  criticReviewCount: number;
  roomScore: number | null;
  roomVerdict: VerdictInfo | null;
  roomReviewCount: number;
  createdAt: string;
  updatedAt?: string;
}

export interface AdminTitleDTO extends Omit<PublicTitleDTO, "seasons"> {
  seasons: AdminSeasonGuideDTO[];
  isPersonalReview: boolean;
  imdbScore: number | null;
  rottenTomatoesScore: number | null;
  metacriticScore: number | null;
  ignScore: number | null;
  indianExpressScore: number | null;
  toiScore: number | null;
  letterboxdScore: number | null;
  justWatchScore: number | null;
  traktScore: number | null;
  bollywoodHungamaScore: number | null;
  moctaleScore: number | null;
}

export interface RoomReviewDTO {
  id: string;
  titleId: string;
  userId: string;
  seasonNumber: number;
  userName: string;
  userAvatarUrl: string | null;
  userVerified: boolean;
  userIsCritic: boolean;
  userCriticPublication: string | null;
  score: number;
  comment: string | null;
  externalReviewUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Strips all private 8-platform inputs and internal admin flags so customers
 * only ever see The Founder's Cut and The Room.
 */
function normalizeCastDetails(
  raw: unknown,
  fallbackNames: string[]
): CastDetailDTO[] {
  if (Array.isArray(raw) && raw.length > 0) {
    return raw
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
      .map((item) => ({
        tmdbPersonId:
          typeof item.tmdbPersonId === "number" ? item.tmdbPersonId : null,
        name: String(item.name ?? "").trim(),
        character: item.character ? String(item.character).trim() : null,
        profileUrl: item.profileUrl ? String(item.profileUrl).trim() : null,
      }))
      .filter((item) => Boolean(item.name));
  }
  return fallbackNames.map((name) => ({
    tmdbPersonId: null,
    name,
    character: null,
    profileUrl: null,
  }));
}

function normalizeAdminSeasons(raw: unknown): AdminSeasonGuideDTO[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === "object")
    )
    .map((item) => {
      const num = Number(item.seasonNumber ?? 0);
      const rawPoster = item.posterUrl ? String(item.posterUrl).trim() : "";
      const rawDate = item.airDate ? String(item.airDate).trim().slice(0, 10) : "";
      const ep =
        item.episodeCount !== null && item.episodeCount !== undefined
          ? Number(item.episodeCount)
          : null;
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
        seasonNumber: Number.isFinite(num) ? num : 0,
        name: String(item.name ?? "").trim() || `Season ${num}`,
        episodeCount: ep !== null && Number.isFinite(ep) && ep > 0 ? ep : null,
        airDate: /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null,
        posterUrl: rawPoster && isSafeLogoUrl(rawPoster) ? rawPoster : null,
        overview: item.overview ? String(item.overview).trim() || null : null,
        score:
          rawScore !== null && Number.isFinite(rawScore) && rawScore > 0
            ? rawScore
            : null,
        review: item.review ? String(item.review).trim() || null : null,
        criticScore:
          rawCriticScore !== null && Number.isFinite(rawCriticScore) && rawCriticScore > 0
            ? rawCriticScore
            : null,
        criticReviewCount:
          Number.isFinite(rawCriticCount) && rawCriticCount > 0
            ? Math.floor(rawCriticCount)
            : 0,
        roomScore:
          rawRoomScore !== null && Number.isFinite(rawRoomScore) && rawRoomScore > 0
            ? rawRoomScore
            : null,
        roomReviewCount:
          Number.isFinite(rawRoomCount) && rawRoomCount > 0
            ? Math.floor(rawRoomCount)
            : 0,
        isPersonalReview: Boolean(item.isPersonalReview),
        isManualScore: Boolean(item.isManualScore),
        tmdbVoteAverage:
          rawTmdbVote !== null && Number.isFinite(rawTmdbVote) && rawTmdbVote > 0
            ? rawTmdbVote
            : null,
      };
    })
    .filter((s) => s.seasonNumber > 0)
    .sort((a, b) => a.seasonNumber - b.seasonNumber);
}

function normalizeSeasons(raw: unknown): SeasonGuideDTO[] {
  return normalizeAdminSeasons(raw).map((s) => ({
    seasonNumber: s.seasonNumber,
    name: s.name,
    episodeCount: s.episodeCount,
    airDate: s.airDate,
    posterUrl: s.posterUrl,
    overview: s.overview,
    score: s.score,
    review: s.review,
    criticScore: s.criticScore,
    criticReviewCount: s.criticReviewCount,
    roomScore: s.roomScore,
    roomReviewCount: s.roomReviewCount,
  }));
}

function isSafeLogoUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function normalizeWatchProviders(raw: unknown): WatchProviderDTO[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 12)
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === "object")
    )
    .map((item) => {
      const t = String(item.type ?? "STREAM").toUpperCase();
      const type: WatchProviderType =
        t === "THEATER" ? "THEATER" : t === "RENT" ? "RENT" : "STREAM";
      const rawLogo = item.logoUrl ? String(item.logoUrl).trim() : "";
      return {
        name: String(item.name ?? "").trim().slice(0, 60),
        logoUrl: rawLogo && isSafeLogoUrl(rawLogo) ? rawLogo : null,
        type,
      };
    })
    .filter((item) => Boolean(item.name));
}

export const UPCOMING_VERDICT: VerdictInfo = {
  tier: "flex",
  message: "Coming Soon — Verdict Pending",
  shortTag: "Coming Soon",
  accentText: "text-amber-300",
  badgeClass: "bg-amber-400/15 text-amber-200 border-amber-400/35",
  barClass: "bg-amber-400",
  glowClass: "shadow-amber-400/20",
  scoreBgClass: "bg-amber-400 text-black",
};

/**
 * Lightweight Prisma select for catalog grids, carousels & /api/titles.
 * Omits multi-KB full written essays (foundersCutReview), full castDetails JSON,
 * and full seasons JSON so /explore and /api/titles stay ~90% smaller & 10x faster.
 */
export const PUBLIC_CARD_SELECT = {
  id: true,
  slug: true,
  title: true,
  type: true,
  releaseYear: true,
  releaseDate: true,
  runtime: true,
  status: true,
  language: true,
  tagline: true,
  certification: true,
  directorOrCreator: true,
  networkOrStudio: true,
  digitalReleaseDate: true,
  budget: true,
  revenue: true,
  genres: true,
  castMembers: true,
  intro: true,
  posterUrl: true,
  backdropUrl: true,
  trailerKey: true,
  watchProviders: true,
  inTheaters: true,
  nowPlayingRegions: true,
  isFeatured: true,
  isUpcoming: true,
  notifyCount: true,
  hasFoundersCut: true,
  foundersCutScore: true,
  criticScore: true,
  criticReviewCount: true,
  roomScore: true,
  roomReviewCount: true,
  createdAt: true,
} as const;

export const PUBLIC_FEED_SELECT = {
  ...PUBLIC_CARD_SELECT,
  seasons: true,
} as const;

export type PublicCardRow = Pick<
  Title,
  keyof typeof PUBLIC_CARD_SELECT
> & {
  seasons?: Title["seasons"] | null;
};

/**
 * Strips heavy written season reviews/overviews so feed responses remain compact
 * while preserving upcoming season dates & posters for Coming Soon cards.
 */
function normalizeCompactSeasons(raw: unknown): SeasonGuideDTO[] {
  return normalizeAdminSeasons(raw).map((s) => ({
    seasonNumber: s.seasonNumber,
    name: s.name,
    episodeCount: s.episodeCount,
    airDate: s.airDate,
    posterUrl: s.posterUrl,
    overview: null,
    score: s.score,
    review: null,
    criticScore: s.criticScore,
    criticReviewCount: s.criticReviewCount,
    roomScore: s.roomScore,
    roomReviewCount: s.roomReviewCount,
  }));
}

export function toPublicCardTitle(
  title: PublicCardRow,
  options?: { includeCompactSeasons?: boolean }
): PublicTitleDTO {
  const mediaType = title.type as MediaType;
  const watchProviders = normalizeWatchProviders(title.watchProviders);
  const verdictOpts = {
    isClassic: shouldUseHomeMovieVerdict({
      type: mediaType,
      isUpcoming: title.isUpcoming,
      releaseYear: title.releaseYear,
      releaseDate: title.releaseDate,
      inTheaters: Boolean(title.inTheaters),
      watchProviders,
      digitalReleaseDate: title.digitalReleaseDate,
      budget: title.budget,
      revenue: title.revenue,
    }),
  };
  return {
    id: title.id,
    slug: title.slug,
    title: title.title,
    type: mediaType,
    releaseYear: title.releaseYear,
    releaseDate: title.releaseDate
      ? title.releaseDate.toISOString().slice(0, 10)
      : null,
    runtime: title.runtime,
    status: title.status,
    language: title.language,
    tagline: title.tagline ?? null,
    certification: title.certification ?? null,
    directorOrCreator: title.directorOrCreator ?? null,
    networkOrStudio: title.networkOrStudio ?? null,
    digitalReleaseDate: title.digitalReleaseDate
      ? title.digitalReleaseDate.toISOString().slice(0, 10)
      : null,
    seasons:
      options?.includeCompactSeasons && title.seasons
        ? normalizeCompactSeasons(title.seasons)
        : [],
    budget: title.budget !== null ? Number(title.budget) : null,
    revenue: title.revenue !== null ? Number(title.revenue) : null,
    genres: title.genres,
    castMembers: title.castMembers,
    castDetails: [],
    intro: title.intro,
    posterUrl: title.posterUrl,
    backdropUrl: title.backdropUrl,
    trailerKey: title.trailerKey,
    watchProviders,
    inTheaters: Boolean(title.inTheaters),
    nowPlayingRegions: Array.isArray(title.nowPlayingRegions)
      ? title.nowPlayingRegions
      : [],
    isFeatured: title.isFeatured,
    isUpcoming: title.isUpcoming,
    notifyCount: title.notifyCount,
    hasFoundersCut: title.isUpcoming ? false : title.hasFoundersCut,
    foundersCutScore: title.isUpcoming ? 0 : title.foundersCutScore,
    foundersCutVerdict: title.isUpcoming
      ? UPCOMING_VERDICT
      : getVerdict(title.foundersCutScore, mediaType, verdictOpts),
    foundersCutReview: null,
    criticScore: title.criticScore,
    criticVerdict:
      title.criticScore !== null
        ? getVerdict(title.criticScore, mediaType, verdictOpts)
        : null,
    criticReviewCount: title.criticReviewCount,
    roomScore: title.isUpcoming ? null : title.roomScore,
    roomVerdict:
      !title.isUpcoming && title.roomScore !== null
        ? getVerdict(title.roomScore, mediaType, verdictOpts)
        : null,
    roomReviewCount: title.isUpcoming ? 0 : title.roomReviewCount,
    createdAt: title.createdAt.toISOString(),
  };
}

export function toPublicTitle(title: Title): PublicTitleDTO {
  const mediaType = title.type as MediaType;
  const watchProviders = normalizeWatchProviders(title.watchProviders);
  const verdictOpts = {
    isClassic: shouldUseHomeMovieVerdict({
      type: mediaType,
      isUpcoming: title.isUpcoming,
      releaseYear: title.releaseYear,
      releaseDate: title.releaseDate,
      inTheaters: Boolean(title.inTheaters),
      watchProviders,
      digitalReleaseDate: title.digitalReleaseDate,
      budget: title.budget,
      revenue: title.revenue,
    }),
  };
  return {
    id: title.id,
    slug: title.slug,
    title: title.title,
    type: mediaType,
    releaseYear: title.releaseYear,
    releaseDate: title.releaseDate
      ? title.releaseDate.toISOString().slice(0, 10)
      : null,
    runtime: title.runtime,
    status: title.status,
    language: title.language,
    tagline: title.tagline ?? null,
    certification: title.certification ?? null,
    directorOrCreator: title.directorOrCreator ?? null,
    networkOrStudio: title.networkOrStudio ?? null,
    digitalReleaseDate: title.digitalReleaseDate
      ? title.digitalReleaseDate.toISOString().slice(0, 10)
      : null,
    seasons: normalizeSeasons(title.seasons),
    budget: title.budget !== null ? Number(title.budget) : null,
    revenue: title.revenue !== null ? Number(title.revenue) : null,
    genres: title.genres,
    castMembers: title.castMembers,
    castDetails: normalizeCastDetails(title.castDetails, title.castMembers),
    intro: title.intro,
    posterUrl: title.posterUrl,
    backdropUrl: title.backdropUrl,
    trailerKey: title.trailerKey,
    watchProviders,
    inTheaters: Boolean(title.inTheaters),
    nowPlayingRegions: Array.isArray(title.nowPlayingRegions)
      ? title.nowPlayingRegions
      : [],
    isFeatured: title.isFeatured,
    isUpcoming: title.isUpcoming,
    notifyCount: title.notifyCount,
    hasFoundersCut: title.isUpcoming ? false : title.hasFoundersCut,
    foundersCutScore: title.isUpcoming ? 0 : title.foundersCutScore,
    foundersCutVerdict: title.isUpcoming
      ? UPCOMING_VERDICT
      : getVerdict(title.foundersCutScore, mediaType, verdictOpts),
    foundersCutReview: title.isUpcoming ? null : title.foundersCutReview,
    // Approved Critics can post early press-screening reviews on upcoming titles!
    criticScore: title.criticScore,
    criticVerdict:
      title.criticScore !== null
        ? getVerdict(title.criticScore, mediaType, verdictOpts)
        : null,
    criticReviewCount: title.criticReviewCount,
    roomScore: title.isUpcoming ? null : title.roomScore,
    roomVerdict:
      !title.isUpcoming && title.roomScore !== null
        ? getVerdict(title.roomScore, mediaType, verdictOpts)
        : null,
    roomReviewCount: title.isUpcoming ? 0 : title.roomReviewCount,
    createdAt: title.createdAt.toISOString(),
    updatedAt: (title.foundersCutPublishedAt ?? title.createdAt).toISOString(),
  };
}

export function toAdminTitle(title: Title): AdminTitleDTO {
  return {
    ...toPublicTitle(title),
    seasons: normalizeAdminSeasons(title.seasons),
    isPersonalReview: title.isPersonalReview,
    imdbScore: title.imdbScore,
    rottenTomatoesScore: title.rottenTomatoesScore,
    metacriticScore: title.metacriticScore,
    ignScore: title.ignScore,
    indianExpressScore: title.indianExpressScore,
    toiScore: title.toiScore,
    letterboxdScore: title.letterboxdScore,
    justWatchScore: title.justWatchScore,
    traktScore: title.traktScore,
    bollywoodHungamaScore: title.bollywoodHungamaScore,
    moctaleScore: title.moctaleScore,
  };
}

export function toRoomReviewDTO(
  review: RoomReview & {
    user: {
      name: string;
      avatarUrl?: string | null;
      emailVerified?: boolean;
      isCritic?: boolean;
      criticPublication?: string | null;
    };
  }
): RoomReviewDTO {
  return {
    id: review.id,
    titleId: review.titleId,
    userId: review.userId,
    seasonNumber: review.seasonNumber ?? 0,
    userName: review.user.name,
    userAvatarUrl: review.user.avatarUrl ?? null,
    userVerified: Boolean(review.user.emailVerified),
    userIsCritic: Boolean(review.user.isCritic),
    userCriticPublication: review.user.criticPublication ?? null,
    score: review.score,
    comment: review.comment,
    externalReviewUrl: review.externalReviewUrl ?? null,
    createdAt: review.createdAt.toISOString(),
    updatedAt: review.updatedAt.toISOString(),
  };
}
