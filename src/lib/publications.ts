import { prisma } from "./prisma";
import {
  formatCriticLinkLabel,
  getPublicationSlugForName,
  isGenericPublicationName,
  resolvePublicCriticLinks,
  slugifyPublication,
} from "./critics";
import { snapToSteppedScale, type MediaType } from "./scoring";

export {
  getPublicationSlugForName,
  isGenericPublicationName,
  slugifyPublication,
};

export interface PublicationContributorSummary {
  id: string;
  name: string;
  avatarUrl: string | null;
  criticBio: string | null;
  reviewCount: number;
  avgScore: number | null;
  approvedDate: string;
}

export interface PublicationSummaryDTO {
  id: string | null;
  slug: string;
  name: string;
  websiteUrl: string | null;
  websiteLinks: Array<{ url: string; label: string }>;
  logoUrl: string | null;
  bio: string | null;
  isConfigured: boolean;
  contributorCount: number;
  reviewCount: number;
  avgScore: number | null;
  contributors: PublicationContributorSummary[];
}

export interface PublicationReviewDTO {
  id: string;
  score: number;
  seasonNumber: number;
  comment: string | null;
  externalReviewUrl: string | null;
  createdAt: string;
  writer: {
    id: string;
    name: string;
    avatarUrl: string | null;
  };
  title: {
    id: string;
    slug: string;
    title: string;
    type: MediaType;
    releaseYear: number;
    releaseDate: string | null;
    posterUrl: string;
    isUpcoming: boolean;
    hasFoundersCut: boolean;
    foundersCutScore: number;
  };
}

export interface PublicationHubDTO extends PublicationSummaryDTO {
  reviews: PublicationReviewDTO[];
}

const SOCIAL_HOSTS = [
  "youtube.com",
  "youtu.be",
  "x.com",
  "twitter.com",
  "instagram.com",
  "tiktok.com",
  "facebook.com",
  "bsky.app",
  "threads.net",
  "threads.com",
  "linktr.ee",
];

function normalizeHostKey(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return null;
  }
}

function isSocialHost(host: string): boolean {
  return SOCIAL_HOSTS.some((s) => host === s || host.endsWith(`.${s}`));
}

function extractOfficialWebsiteLinks(
  links: Array<{ url: string; label: string }>
): Array<{ url: string; label: string }> {
  const seenHosts = new Set<string>();
  const nonSocial: Array<{ url: string; label: string }> = [];

  for (const item of links) {
    const host = normalizeHostKey(item.url);
    if (!host || isSocialHost(host) || seenHosts.has(host)) continue;
    seenHosts.add(host);
    nonSocial.push(item);
  }

  if (nonSocial.length > 0) return nonSocial;
  return links[0] ? [links[0]] : [];
}

function mergeWebsiteLinks(
  existing: Array<{ url: string; label: string }>,
  incoming: Array<{ url: string; label: string }>
): Array<{ url: string; label: string }> {
  const seenHosts = new Set<string>();
  const merged: Array<{ url: string; label: string }> = [];
  for (const item of [...existing, ...incoming]) {
    const host = normalizeHostKey(item.url);
    if (!host || seenHosts.has(host)) continue;
    seenHosts.add(host);
    merged.push(item);
  }
  return merged;
}

/**
 * Returns all public Publication Hubs (configured `Publication` records + any active
 * Approved Critics grouped cleanly by publication slug).
 */
export async function getAllPublicPublications(): Promise<PublicationSummaryDTO[]> {
  const [configuredPubs, criticsRaw] = await Promise.all([
    prisma.publication.findMany({
      orderBy: [{ name: "asc" }],
    }),
    prisma.user.findMany({
      where: { isCritic: true },
      select: {
        id: true,
        name: true,
        avatarUrl: true,
        criticBio: true,
        criticPublication: true,
        publicationId: true,
        criticApprovedAt: true,
        criticProfileLinks: true,
        createdAt: true,
        reviews: { select: { score: true } },
        criticApplications: {
          where: { status: "APPROVED" },
          orderBy: { reviewedAt: "desc" },
          take: 1,
          select: { publicationName: true, portfolioLinks: true },
        },
      },
    }),
  ]);

  const bySlug = new Map<
    string,
    {
      id: string | null;
      slug: string;
      name: string;
      websiteUrl: string | null;
      websiteLinks: Array<{ url: string; label: string }>;
      logoUrl: string | null;
      bio: string | null;
      isConfigured: boolean;
      scores: number[];
      contributors: PublicationContributorSummary[];
    }
  >();

  const configuredById = new Map<string, string>();
  for (const pub of configuredPubs) {
    configuredById.set(pub.id, pub.slug);
    const configuredLinks = pub.websiteUrl
      ? [{ url: pub.websiteUrl, label: formatCriticLinkLabel(pub.websiteUrl) }]
      : [];
    bySlug.set(pub.slug, {
      id: pub.id,
      slug: pub.slug,
      name: pub.name,
      websiteUrl: pub.websiteUrl,
      websiteLinks: configuredLinks,
      logoUrl: pub.logoUrl,
      bio: pub.bio,
      isConfigured: true,
      scores: [],
      contributors: [],
    });
  }

  const orderedCritics = [...criticsRaw].sort(
    (a, b) =>
      (a.criticApprovedAt ?? a.createdAt).getTime() -
      (b.criticApprovedAt ?? b.createdAt).getTime()
  );

  for (const c of orderedCritics) {
    const explicitSlug = c.publicationId ? configuredById.get(c.publicationId) ?? null : null;
    const rawPubName =
      c.criticPublication?.trim() ||
      c.criticApplications[0]?.publicationName?.trim() ||
      null;
    const derivedSlug = explicitSlug ?? getPublicationSlugForName(rawPubName);
    if (!derivedSlug) continue;

    let entry = bySlug.get(derivedSlug);
    if (!entry) {
      const publicLinks = resolvePublicCriticLinks(
        c.criticProfileLinks,
        c.criticApplications[0]?.portfolioLinks,
        6
      );
      const officialLinks = extractOfficialWebsiteLinks(publicLinks);
      entry = {
        id: null,
        slug: derivedSlug,
        name: rawPubName!,
        websiteUrl: officialLinks[0]?.url ?? null,
        websiteLinks: officialLinks,
        logoUrl: null,
        bio: null,
        isConfigured: false,
        scores: [],
        contributors: [],
      };
      bySlug.set(derivedSlug, entry);
    } else if (!entry.isConfigured) {
      const publicLinks = resolvePublicCriticLinks(
        c.criticProfileLinks,
        c.criticApplications[0]?.portfolioLinks,
        6
      );
      const officialLinks = extractOfficialWebsiteLinks(publicLinks);
      entry.websiteLinks = mergeWebsiteLinks(entry.websiteLinks, officialLinks);
      if (!entry.websiteUrl) {
        entry.websiteUrl = entry.websiteLinks[0]?.url ?? null;
      }
    } else if (!entry.websiteUrl) {
      const publicLinks = resolvePublicCriticLinks(
        c.criticProfileLinks,
        c.criticApplications[0]?.portfolioLinks,
        6
      );
      const officialLinks = extractOfficialWebsiteLinks(publicLinks);
      entry.websiteUrl = officialLinks[0]?.url ?? null;
      entry.websiteLinks = officialLinks.slice(0, 1);
    }

    const reviewCount = c.reviews.length;
    const avgScore =
      reviewCount > 0
        ? snapToSteppedScale(
            c.reviews.reduce((sum, r) => sum + r.score, 0) / reviewCount
          )
        : null;
    for (const r of c.reviews) {
      entry.scores.push(r.score);
    }

    entry.contributors.push({
      id: c.id,
      name: c.name,
      avatarUrl: c.avatarUrl ?? null,
      criticBio: c.criticBio ?? null,
      reviewCount,
      avgScore,
      approvedDate: (c.criticApprovedAt ?? c.createdAt).toLocaleDateString("en-US", {
        month: "short",
        year: "numeric",
      }),
    });
  }

  return Array.from(bySlug.values())
    .filter((entry) => entry.isConfigured || entry.contributors.length > 0)
    .map((entry) => ({
      id: entry.id,
      slug: entry.slug,
      name: entry.name,
      websiteUrl: entry.websiteUrl,
      websiteLinks: entry.websiteLinks,
      logoUrl: entry.logoUrl,
      bio: entry.bio,
      isConfigured: entry.isConfigured,
      contributorCount: entry.contributors.length,
      reviewCount: entry.scores.length,
      avgScore:
        entry.scores.length > 0
          ? snapToSteppedScale(
              entry.scores.reduce((s, n) => s + n, 0) / entry.scores.length
            )
          : null,
      contributors: entry.contributors,
    }))
    .sort((a, b) => {
      if (b.contributorCount !== a.contributorCount) {
        return b.contributorCount - a.contributorCount;
      }
      if (b.reviewCount !== a.reviewCount) {
        return b.reviewCount - a.reviewCount;
      }
      return a.name.localeCompare(b.name);
    });
}

export type PublicationReviewSort =
  | "release_newest"
  | "release_oldest"
  | "newest_reviewed"
  | "highest"
  | "lowest";

export interface PaginatedPublicationReviewsDTO {
  items: PublicationReviewDTO[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/**
 * Lightweight header + contributors lookup for a Publication Hub (loads ZERO reviews!).
 */
export async function getPublicationSummaryBySlug(
  rawSlug: string
): Promise<PublicationSummaryDTO | null> {
  const cleanSlug = slugifyPublication(rawSlug);
  if (!cleanSlug) return null;
  const all = await getAllPublicPublications();
  return all.find((p) => p.slug === cleanSlug) ?? null;
}

/**
 * Server-side paginated, searchable, filterable reviews query for a Publication Hub.
 * Keeps initial HTML and JSON payloads tiny (~40-60 KB) even with 10,000+ verdicts.
 */
export async function getPaginatedPublicationReviews(params: {
  contributorIds: string[];
  page?: number;
  pageSize?: number;
  mediaType?: "ALL" | "MOVIE" | "TV_SERIES";
  writerId?: string;
  q?: string;
  sort?: PublicationReviewSort;
}): Promise<PaginatedPublicationReviewsDTO> {
  const pageSize = Math.min(48, Math.max(6, Math.floor(params.pageSize ?? 24)));
  const requestedPage = Math.max(1, Math.floor(params.page ?? 1));

  if (params.contributorIds.length === 0) {
    return { items: [], total: 0, page: 1, pageSize, totalPages: 1 };
  }

  const writerFilter =
    params.writerId &&
    params.writerId !== "ALL" &&
    params.contributorIds.includes(params.writerId)
      ? params.writerId
      : null;

  const q = (params.q ?? "").trim();
  const where: Record<string, unknown> = {
    userId: writerFilter ? writerFilter : { in: params.contributorIds },
  };
  if (params.mediaType === "MOVIE" || params.mediaType === "TV_SERIES") {
    where.title = { type: params.mediaType };
  }
  if (q) {
    where.OR = [
      { title: { title: { contains: q, mode: "insensitive" } } },
      { user: { name: { contains: q, mode: "insensitive" } } },
      { comment: { contains: q, mode: "insensitive" } },
    ];
  }

  const sort = params.sort ?? "release_newest";
  const orderBy =
    sort === "release_oldest"
      ? [
          { title: { releaseDate: "asc" as const } },
          { title: { releaseYear: "asc" as const } },
          { createdAt: "asc" as const },
        ]
      : sort === "newest_reviewed"
        ? [{ createdAt: "desc" as const }]
        : sort === "highest"
          ? [{ score: "desc" as const }, { createdAt: "desc" as const }]
          : sort === "lowest"
            ? [{ score: "asc" as const }, { createdAt: "desc" as const }]
            : [
                { title: { releaseDate: { sort: "desc" as const, nulls: "last" as const } } },
                { title: { releaseYear: "desc" as const } },
                { createdAt: "desc" as const },
              ];

  const total = await prisma.roomReview.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);

  const rawReviews = await prisma.roomReview.findMany({
    where,
    orderBy,
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: {
      id: true,
      score: true,
      seasonNumber: true,
      comment: true,
      externalReviewUrl: true,
      createdAt: true,
      user: {
        select: {
          id: true,
          name: true,
          avatarUrl: true,
        },
      },
      title: {
        select: {
          id: true,
          slug: true,
          title: true,
          type: true,
          releaseYear: true,
          releaseDate: true,
          posterUrl: true,
          isUpcoming: true,
          hasFoundersCut: true,
          foundersCutScore: true,
        },
      },
    },
  });

  const items: PublicationReviewDTO[] = rawReviews.map((r) => ({
    id: r.id,
    score: r.score,
    seasonNumber: r.seasonNumber,
    comment: r.comment,
    externalReviewUrl: r.externalReviewUrl,
    createdAt: r.createdAt.toISOString(),
    writer: {
      id: r.user.id,
      name: r.user.name,
      avatarUrl: r.user.avatarUrl ?? null,
    },
    title: {
      id: r.title.id,
      slug: r.title.slug,
      title: r.title.title,
      type: r.title.type,
      releaseYear: r.title.releaseYear,
      releaseDate: r.title.releaseDate?.toISOString() ?? null,
      posterUrl: r.title.posterUrl,
      isUpcoming: r.title.isUpcoming,
      hasFoundersCut: r.title.hasFoundersCut,
      foundersCutScore: r.title.foundersCutScore,
    },
  }));

  return { items, total, page, pageSize, totalPages };
}

/**
 * Loads a complete Publication Hub by slug (explicit `Publication` row or dynamically matched
 * Approved Critics sharing that publication slug), along with all unique verdicts across its contributors.
 */
export async function getPublicationHubBySlug(
  rawSlug: string
): Promise<PublicationHubDTO | null> {
  const cleanSlug = slugifyPublication(rawSlug);
  if (!cleanSlug) return null;

  const all = await getAllPublicPublications();
  const match = all.find((p) => p.slug === cleanSlug);
  if (!match) return null;

  const contributorIds = match.contributors.map((c) => c.id);
  const rawReviews =
    contributorIds.length > 0
      ? await prisma.roomReview.findMany({
          where: { userId: { in: contributorIds } },
          orderBy: [{ createdAt: "desc" }],
          select: {
            id: true,
            score: true,
            seasonNumber: true,
            comment: true,
            externalReviewUrl: true,
            createdAt: true,
            user: {
              select: {
                id: true,
                name: true,
                avatarUrl: true,
              },
            },
            title: {
              select: {
                id: true,
                slug: true,
                title: true,
                type: true,
                releaseYear: true,
                releaseDate: true,
                posterUrl: true,
                isUpcoming: true,
                hasFoundersCut: true,
                foundersCutScore: true,
              },
            },
          },
        })
      : [];

  const reviews: PublicationReviewDTO[] = rawReviews.map((r) => ({
    id: r.id,
    score: r.score,
    seasonNumber: r.seasonNumber,
    comment: r.comment,
    externalReviewUrl: r.externalReviewUrl,
    createdAt: r.createdAt.toISOString(),
    writer: {
      id: r.user.id,
      name: r.user.name,
      avatarUrl: r.user.avatarUrl ?? null,
    },
    title: {
      id: r.title.id,
      slug: r.title.slug,
      title: r.title.title,
      type: r.title.type,
      releaseYear: r.title.releaseYear,
      releaseDate: r.title.releaseDate?.toISOString() ?? null,
      posterUrl: r.title.posterUrl,
      isUpcoming: r.title.isUpcoming,
      hasFoundersCut: r.title.hasFoundersCut,
      foundersCutScore: r.title.foundersCutScore,
    },
  }));

  return {
    ...match,
    reviews,
  };
}
