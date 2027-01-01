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
