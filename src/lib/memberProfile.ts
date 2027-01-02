import { prisma } from "./prisma";
import { getCurrentUser } from "./auth";
import { resolvePublicCriticLinks } from "./critics";
import {
  getVerdict,
  shouldUseHomeMovieVerdict,
  snapToSteppedScale,
  type MediaType,
  type VerdictInfo,
} from "./scoring";

export interface MemberPublicReviewDTO {
  id: string;
  score: number;
  verdict: VerdictInfo;
  comment: string | null;
  externalReviewUrl: string | null;
  createdAt: string;
  updatedAt: string;
  title: {
    id: string;
    slug: string;
    title: string;
    type: MediaType;
    releaseYear: number;
    releaseDate: string | null;
    posterUrl: string;
    language: string;
    isUpcoming: boolean;
    hasFoundersCut: boolean;
    foundersCutScore: number;
    foundersCutVerdict: VerdictInfo;
  };
}

export interface TasteMatchInfo {
  percentage: number;
  sharedCount: number;
}

export interface CriticPortfolioLinkDTO {
  url: string;
  label: string;
}

export interface MemberPublicProfileDTO {
  id: string;
  name: string;
  avatarUrl: string | null;
  emailVerified: boolean;
  isCritic: boolean;
  criticPublication: string | null;
  criticBio: string | null;
  criticLinks: CriticPortfolioLinkDTO[];
  memberSince: string;
  reviewCount: number;
  movieCount: number;
  seriesCount: number;
  averageScore: number | null;
  followerCount: number;
  followingCount: number;
  isFollowing: boolean;
  isSelf: boolean;
  isBlockedByViewer: boolean;
  viewerIsBlocked: boolean;
  tasteMatch: TasteMatchInfo | null;
  reviews: MemberPublicReviewDTO[];
}

export interface MemberPublicMetadataDTO {
  id: string;
  name: string;
  isCritic: boolean;
  criticPublication: string | null;
  reviewCount: number;
}

export type MemberReviewSortMode =
  | "release_newest"
  | "release_oldest"
  | "newest"
  | "highest"
  | "lowest"
  | "az";

export type MemberReviewTierFilter =
  | "ALL"
  | "4.0+"
  | "3.5+"
  | "3.0+"
  | "2.0+"
  | "BELOW_2";

export interface PaginatedMemberReviewsDTO {
  items: MemberPublicReviewDTO[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface MemberPublicProfilePaginatedDTO extends MemberPublicProfileDTO {
  initialTotal: number;
  initialTotalPages: number;
}

export async function loadPublicMemberMetadata(
  id: string
): Promise<MemberPublicMetadataDTO | null> {
  if (!id || id.length > 64) return null;
  const member = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      isCritic: true,
      criticPublication: true,
      _count: { select: { reviews: true } },
    },
  });
  if (!member) return null;
  return {
    id: member.id,
    name: member.name,
    isCritic: member.isCritic,
    criticPublication: member.criticPublication,
    reviewCount: member._count.reviews,
  };
}

const MEMBER_REVIEW_TITLE_SELECT = {
  id: true,
  slug: true,
  title: true,
  type: true,
  releaseYear: true,
  releaseDate: true,
  posterUrl: true,
  language: true,
  hasFoundersCut: true,
  foundersCutScore: true,
  isUpcoming: true,
  inTheaters: true,
  watchProviders: true,
  digitalReleaseDate: true,
  budget: true,
  revenue: true,
} as const;

function mapReviewRowToDTO(r: {
  id: string;
  score: number;
  comment: string | null;
  externalReviewUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
  title: {
    id: string;
    slug: string;
    title: string;
    type: string;
    releaseYear: number;
    releaseDate: Date | null;
    posterUrl: string;
    language: string;
    hasFoundersCut: boolean;
    foundersCutScore: number;
    isUpcoming: boolean;
    inTheaters: boolean;
    watchProviders: unknown;
    digitalReleaseDate: Date | null;
    budget: bigint | null;
    revenue: bigint | null;
  };
}): MemberPublicReviewDTO {
  const mediaType = r.title.type as MediaType;
  const rawProviders = Array.isArray(r.title.watchProviders)
    ? (r.title.watchProviders as Array<{ type?: string }>)
    : [];
  const verdictOpts = {
    isClassic: shouldUseHomeMovieVerdict({
      type: mediaType,
      isUpcoming: r.title.isUpcoming,
      releaseYear: r.title.releaseYear,
      releaseDate: r.title.releaseDate,
      inTheaters: Boolean(r.title.inTheaters),
      watchProviders: rawProviders,
      digitalReleaseDate: r.title.digitalReleaseDate,
      budget: r.title.budget,
      revenue: r.title.revenue,
    }),
  };
  return {
    id: r.id,
    score: r.score,
    verdict: getVerdict(r.score, mediaType, verdictOpts),
    comment: r.comment,
    externalReviewUrl: r.externalReviewUrl ?? null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    title: {
      id: r.title.id,
      slug: r.title.slug,
      title: r.title.title,
      type: mediaType,
      releaseYear: r.title.releaseYear,
      releaseDate: r.title.releaseDate
        ? r.title.releaseDate.toISOString().slice(0, 10)
        : null,
      posterUrl: r.title.posterUrl,
      language: r.title.language,
      isUpcoming: r.title.isUpcoming,
      hasFoundersCut: !r.title.isUpcoming && r.title.hasFoundersCut,
      foundersCutScore: r.title.foundersCutScore,
      foundersCutVerdict: getVerdict(
        r.title.foundersCutScore,
        mediaType,
        verdictOpts
      ),
    },
  };
}

export async function loadPaginatedMemberReviews(params: {
  memberId: string;
  isCritic?: boolean;
  page?: number;
  pageSize?: number;
  tab?: "ALL" | "MOVIE" | "TV_SERIES";
  q?: string;
  tier?: MemberReviewTierFilter;
  sort?: MemberReviewSortMode;
  writtenOnly?: boolean;
}): Promise<PaginatedMemberReviewsDTO | null> {
  if (!params.memberId || params.memberId.length > 64) return null;

  let isCritic = params.isCritic;
  if (isCritic === undefined) {
    const u = await prisma.user.findUnique({
      where: { id: params.memberId },
      select: { isCritic: true },
    });
    if (!u) return null;
    isCritic = u.isCritic;
  }

  const pageSize = Math.min(48, Math.max(6, Math.floor(params.pageSize ?? 24)));
  const requestedPage = Math.max(1, Math.floor(params.page ?? 1));

  const titleWhere: Record<string, unknown> = {};
  if (!isCritic) {
    titleWhere.isUpcoming = false;
  }
  if (params.tab === "MOVIE" || params.tab === "TV_SERIES") {
    titleWhere.type = params.tab;
  }
  const q = (params.q ?? "").trim();
  if (q) {
    titleWhere.title = { contains: q, mode: "insensitive" };
  }

  const where: Record<string, unknown> = {
    userId: params.memberId,
    ...(Object.keys(titleWhere).length > 0 ? { title: titleWhere } : {}),
  };

  if (params.writtenOnly) {
    where.OR = [
      { comment: { not: null } },
      { externalReviewUrl: { not: null } },
    ];
  }

  if (params.tier === "4.0+") {
    where.score = { gte: 4 };
  } else if (params.tier === "3.5+") {
    where.score = { gte: 3.5, lt: 4 };
  } else if (params.tier === "3.0+") {
    where.score = { gte: 3, lt: 3.5 };
  } else if (params.tier === "2.0+") {
    where.score = { gte: 2, lt: 3 };
  } else if (params.tier === "BELOW_2") {
    where.score = { lt: 2 };
  }

  const sort = params.sort ?? "release_newest";
  const orderBy =
    sort === "release_oldest"
      ? [
          { title: { releaseDate: "asc" as const } },
          { title: { releaseYear: "asc" as const } },
          { updatedAt: "desc" as const },
        ]
      : sort === "highest"
        ? [
            { score: "desc" as const },
            { title: { releaseDate: { sort: "desc" as const, nulls: "last" as const } } },
            { title: { releaseYear: "desc" as const } },
          ]
        : sort === "lowest"
          ? [
              { score: "asc" as const },
              { title: { releaseDate: { sort: "desc" as const, nulls: "last" as const } } },
              { title: { releaseYear: "desc" as const } },
            ]
          : sort === "az"
            ? [{ title: { title: "asc" as const } }]
            : sort === "newest"
              ? [{ updatedAt: "desc" as const }]
              : [
                  { title: { releaseDate: { sort: "desc" as const, nulls: "last" as const } } },
                  { title: { releaseYear: "desc" as const } },
                  { updatedAt: "desc" as const },
                ];

  const total = await prisma.roomReview.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);

  const rows = await prisma.roomReview.findMany({
    where,
    orderBy,
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: {
      id: true,
      score: true,
      comment: true,
      externalReviewUrl: true,
      createdAt: true,
      updatedAt: true,
      title: { select: MEMBER_REVIEW_TITLE_SELECT },
    },
  });

  return {
    items: rows.map((r) => mapReviewRowToDTO(r)),
    total,
    page,
    pageSize,
    totalPages,
  };
}

/**
 * Fast Web SSR loader: fetches profile summary + lightweight stats + Page 1 (24 reviews) ONLY!
 * Drops large critic profiles (3,500+ verdicts) from ~12.6 MB down to ~70 KB.
 */
export async function loadPublicMemberProfilePaginated(
  id: string,
  pageSize = 24
): Promise<MemberPublicProfilePaginatedDTO | null> {
  if (!id || id.length > 64) return null;

  const [viewer, member] = await Promise.all([
    getCurrentUser(),
    prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        avatarUrl: true,
        emailVerified: true,
        isCritic: true,
        criticPublication: true,
        criticBio: true,
        criticProfileLinks: true,
        createdAt: true,
        criticApplications: {
          where: { status: "APPROVED" },
          orderBy: { reviewedAt: "desc" },
          take: 1,
          select: { portfolioLinks: true },
        },
        _count: {
          select: { followers: true, following: true },
        },
      },
    }),
  ]);

  if (!member) return null;

  const isSelf = viewer?.userId === member.id;
  let isFollowing = false;
  let isBlockedByViewer = false;
  let viewerIsBlocked = false;
  let tasteMatch: TasteMatchInfo | null = null;

  const [lightReviews, firstPage, relationData] = await Promise.all([
    prisma.roomReview.findMany({
      where: {
        userId: member.id,
        ...(!member.isCritic ? { title: { isUpcoming: false } } : {}),
      },
      select: {
        titleId: true,
        score: true,
        title: { select: { type: true } },
      },
    }),
    loadPaginatedMemberReviews({
      memberId: member.id,
      isCritic: member.isCritic,
      page: 1,
      pageSize,
      sort: "release_newest",
    }),
    viewer && !isSelf
      ? Promise.all([
          prisma.userFollow.findUnique({
            where: {
              followerId_followingId: {
                followerId: viewer.userId,
                followingId: member.id,
              },
            },
            select: { id: true },
          }),
          prisma.roomReview.findMany({
            where: { userId: viewer.userId },
            select: { titleId: true, score: true },
          }),
          prisma.userBlock.findMany({
            where: {
              OR: [
                { blockerId: viewer.userId, blockedId: member.id },
                { blockerId: member.id, blockedId: viewer.userId },
              ],
            },
            select: { blockerId: true, blockedId: true },
          }),
        ])
      : Promise.resolve(null),
  ]);

  if (relationData && viewer) {
    const [followRow, viewerReviews, blocks] = relationData;
    isFollowing = Boolean(followRow);
    isBlockedByViewer = blocks.some(
      (b) => b.blockerId === viewer.userId && b.blockedId === member.id
    );
    viewerIsBlocked = blocks.some(
      (b) => b.blockerId === member.id && b.blockedId === viewer.userId
    );
    if (viewerReviews.length > 0 && lightReviews.length > 0) {
      const viewerMap = new Map(viewerReviews.map((r) => [r.titleId, r.score]));
      let totalDiff = 0;
      let sharedCount = 0;
      for (const r of lightReviews) {
        const myScore = viewerMap.get(r.titleId);
        if (myScore !== undefined) {
          totalDiff += Math.abs(myScore - r.score);
          sharedCount += 1;
        }
      }
      if (sharedCount > 0) {
        const avgDiff = totalDiff / sharedCount;
        const pct = Math.max(0, Math.min(100, Math.round((1 - avgDiff / 5) * 100)));
        tasteMatch = { percentage: pct, sharedCount };
      }
    }
  }

  const reviewCount = lightReviews.length;
  const movieCount = lightReviews.filter((r) => r.title.type === "MOVIE").length;
  const seriesCount = lightReviews.filter((r) => r.title.type === "TV_SERIES").length;
  const averageScore =
    reviewCount > 0
      ? snapToSteppedScale(
          lightReviews.reduce((acc, r) => acc + r.score, 0) / reviewCount
        )
      : null;

  const criticLinks: CriticPortfolioLinkDTO[] = member.isCritic
    ? resolvePublicCriticLinks(
        member.criticProfileLinks,
        member.criticApplications[0]?.portfolioLinks,
        6
      )
    : [];

  return {
    id: member.id,
    name: member.name,
    avatarUrl: member.avatarUrl ?? null,
    emailVerified: member.emailVerified,
    isCritic: member.isCritic,
    criticPublication: member.criticPublication,
    criticBio: member.isCritic ? member.criticBio?.trim() || null : null,
    criticLinks,
    memberSince: member.createdAt.toISOString(),
    reviewCount,
    movieCount,
    seriesCount,
    averageScore,
    followerCount: member._count.followers,
    followingCount: member._count.following,
    isFollowing,
    isSelf,
    isBlockedByViewer,
    viewerIsBlocked,
    tasteMatch,
    reviews: firstPage?.items ?? [],
    initialTotal: firstPage?.total ?? reviewCount,
    initialTotalPages: firstPage?.totalPages ?? 1,
  };
}

export async function loadPublicMemberProfile(
  id: string
): Promise<MemberPublicProfileDTO | null> {
  if (!id || id.length > 64) return null;

  const [viewer, member] = await Promise.all([
    getCurrentUser(),
    prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        avatarUrl: true,
        emailVerified: true,
        isCritic: true,
        criticPublication: true,
        criticBio: true,
        criticProfileLinks: true,
        createdAt: true,
        criticApplications: {
          where: { status: "APPROVED" },
          orderBy: { reviewedAt: "desc" },
          take: 1,
          select: {
            portfolioLinks: true,
          },
        },
        _count: {
          select: {
            followers: true,
            following: true,
          },
        },
        reviews: {
          orderBy: { updatedAt: "desc" },
          select: {
            id: true,
            titleId: true,
            score: true,
            comment: true,
            externalReviewUrl: true,
            createdAt: true,
            updatedAt: true,
            title: {
              select: {
                id: true,
                slug: true,
                title: true,
                type: true,
                releaseYear: true,
                releaseDate: true,
                posterUrl: true,
                language: true,
                hasFoundersCut: true,
                foundersCutScore: true,
                isUpcoming: true,
                inTheaters: true,
                watchProviders: true,
                digitalReleaseDate: true,
                budget: true,
                revenue: true,
              },
            },
          },
        },
      },
    }),
  ]);

  if (!member) return null;

  const isSelf = viewer?.userId === member.id;
  let isFollowing = false;
  let isBlockedByViewer = false;
  let viewerIsBlocked = false;
  let tasteMatch: TasteMatchInfo | null = null;

  if (viewer && !isSelf) {
    const [followRow, viewerReviews, blocks] = await Promise.all([
      prisma.userFollow.findUnique({
        where: {
          followerId_followingId: {
            followerId: viewer.userId,
            followingId: member.id,
          },
        },
        select: { id: true },
      }),
      prisma.roomReview.findMany({
        where: { userId: viewer.userId },
        select: { titleId: true, score: true },
      }),
      prisma.userBlock.findMany({
        where: {
          OR: [
            { blockerId: viewer.userId, blockedId: member.id },
            { blockerId: member.id, blockedId: viewer.userId },
          ],
        },
        select: { blockerId: true, blockedId: true },
      }),
    ]);

    isFollowing = Boolean(followRow);
    isBlockedByViewer = blocks.some(
      (b) => b.blockerId === viewer.userId && b.blockedId === member.id
    );
    viewerIsBlocked = blocks.some(
      (b) => b.blockerId === member.id && b.blockedId === viewer.userId
    );

    if (viewerReviews.length > 0 && member.reviews.length > 0) {
      const viewerMap = new Map(viewerReviews.map((r) => [r.titleId, r.score]));
      let totalDiff = 0;
      let sharedCount = 0;
      for (const r of member.reviews) {
        const myScore = viewerMap.get(r.titleId);
        if (myScore !== undefined) {
          totalDiff += Math.abs(myScore - r.score);
          sharedCount += 1;
        }
      }
      if (sharedCount > 0) {
        const avgDiff = totalDiff / sharedCount;
        const pct = Math.max(0, Math.min(100, Math.round((1 - avgDiff / 5) * 100)));
        tasteMatch = { percentage: pct, sharedCount };
      }
    }
  }

  const publicReviews: MemberPublicReviewDTO[] = member.reviews
    .filter((r) => !r.title.isUpcoming || member.isCritic)
    .map((r) => {
      const mediaType = r.title.type as MediaType;
      const rawProviders = Array.isArray(r.title.watchProviders)
        ? (r.title.watchProviders as Array<{ type?: string }>)
        : [];
      const verdictOpts = {
        isClassic: shouldUseHomeMovieVerdict({
          type: mediaType,
          isUpcoming: r.title.isUpcoming,
          releaseYear: r.title.releaseYear,
          releaseDate: r.title.releaseDate,
          inTheaters: Boolean(r.title.inTheaters),
          watchProviders: rawProviders,
          digitalReleaseDate: r.title.digitalReleaseDate,
          budget: r.title.budget,
          revenue: r.title.revenue,
        }),
      };
      return {
        id: r.id,
        score: r.score,
        verdict: getVerdict(r.score, mediaType, verdictOpts),
        comment: r.comment,
        externalReviewUrl: r.externalReviewUrl ?? null,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
        title: {
          id: r.title.id,
          slug: r.title.slug,
          title: r.title.title,
          type: mediaType,
          releaseYear: r.title.releaseYear,
          releaseDate: r.title.releaseDate
            ? r.title.releaseDate.toISOString().slice(0, 10)
            : null,
          posterUrl: r.title.posterUrl,
          language: r.title.language,
          isUpcoming: r.title.isUpcoming,
          hasFoundersCut: !r.title.isUpcoming && r.title.hasFoundersCut,
          foundersCutScore: r.title.foundersCutScore,
          foundersCutVerdict: getVerdict(
            r.title.foundersCutScore,
            mediaType,
            verdictOpts
          ),
        },
      };
    });

  const reviewCount = publicReviews.length;
  const movieCount = publicReviews.filter((r) => r.title.type === "MOVIE").length;
  const seriesCount = publicReviews.filter(
    (r) => r.title.type === "TV_SERIES"
  ).length;
  const averageScore =
    reviewCount > 0
      ? snapToSteppedScale(
          publicReviews.reduce((acc, r) => acc + r.score, 0) / reviewCount
        )
      : null;

  const criticLinks: CriticPortfolioLinkDTO[] = member.isCritic
    ? resolvePublicCriticLinks(
        member.criticProfileLinks,
        member.criticApplications[0]?.portfolioLinks,
        6
      )
    : [];

  return {
    id: member.id,
    name: member.name,
    avatarUrl: member.avatarUrl ?? null,
    emailVerified: member.emailVerified,
    isCritic: member.isCritic,
    criticPublication: member.criticPublication,
    criticBio: member.isCritic ? member.criticBio?.trim() || null : null,
    criticLinks,
    memberSince: member.createdAt.toISOString(),
    reviewCount,
    movieCount,
    seriesCount,
    averageScore,
    followerCount: member._count.followers,
    followingCount: member._count.following,
    isFollowing,
    isSelf,
    isBlockedByViewer,
    viewerIsBlocked,
    tasteMatch,
    reviews: publicReviews,
  };
}
