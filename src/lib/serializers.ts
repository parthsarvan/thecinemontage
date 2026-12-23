import type { Title, RoomReview } from "@prisma/client";
import { getVerdict, type MediaType, type VerdictInfo } from "./scoring";

export interface CastDetailDTO {
  name: string;
  character: string | null;
  profileUrl: string | null;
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
  budget: number | null;
  revenue: number | null;
  genres: string[];
  castMembers: string[];
  castDetails: CastDetailDTO[];
  intro: string;
  posterUrl: string;
  backdropUrl: string | null;
  isFeatured: boolean;
  isUpcoming: boolean;
  notifyCount: number;
  foundersCutScore: number;
  foundersCutVerdict: VerdictInfo;
  foundersCutReview: string | null;
  roomScore: number | null;
  roomVerdict: VerdictInfo | null;
  roomReviewCount: number;
  createdAt: string;
}

export interface AdminTitleDTO extends PublicTitleDTO {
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
  userName: string;
  score: number;
  comment: string | null;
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
        name: String(item.name ?? "").trim(),
        character: item.character ? String(item.character).trim() : null,
        profileUrl: item.profileUrl ? String(item.profileUrl).trim() : null,
      }))
      .filter((item) => Boolean(item.name));
  }
  return fallbackNames.map((name) => ({
    name,
    character: null,
    profileUrl: null,
  }));
}

export function toPublicTitle(title: Title): PublicTitleDTO {
  const mediaType = title.type as MediaType;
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
    budget: title.budget !== null ? Number(title.budget) : null,
    revenue: title.revenue !== null ? Number(title.revenue) : null,
    genres: title.genres,
    castMembers: title.castMembers,
    castDetails: normalizeCastDetails(title.castDetails, title.castMembers),
    intro: title.intro,
    posterUrl: title.posterUrl,
    backdropUrl: title.backdropUrl,
    isFeatured: title.isFeatured,
    isUpcoming: title.isUpcoming,
    notifyCount: title.notifyCount,
    foundersCutScore: title.foundersCutScore,
    foundersCutVerdict: getVerdict(title.foundersCutScore, mediaType),
    foundersCutReview: title.foundersCutReview,
    roomScore: title.roomScore,
    roomVerdict:
      title.roomScore !== null ? getVerdict(title.roomScore, mediaType) : null,
    roomReviewCount: title.roomReviewCount,
    createdAt: title.createdAt.toISOString(),
  };
}

export function toAdminTitle(title: Title): AdminTitleDTO {
  return {
    ...toPublicTitle(title),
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
  review: RoomReview & { user: { name: string } }
): RoomReviewDTO {
  return {
    id: review.id,
    titleId: review.titleId,
    userId: review.userId,
    userName: review.user.name,
    score: review.score,
    comment: review.comment,
    createdAt: review.createdAt.toISOString(),
    updatedAt: review.updatedAt.toISOString(),
  };
}
