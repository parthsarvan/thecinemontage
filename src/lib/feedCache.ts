import { prisma } from "./prisma";
import { PUBLIC_FEED_SELECT, toPublicCardTitle, type PublicTitleDTO } from "./serializers";
import { buildHomeFeed, getReleaseTimestamp, type HomeFeed } from "./feed";
import type { MediaType } from "./scoring";

export type FeedMode = "ALL" | MediaType;

export interface CachedFeedBundle {
  feed: HomeFeed;
  totalCount: number;
  tonightsPicks: PublicTitleDTO[];
  tonightsTotal: number;
  builtAt: number;
}

const FEED_CACHE_TTL_MS = 60_000; // 60 seconds

const cacheStore = new Map<FeedMode, CachedFeedBundle>();
const inflightBuilds = new Map<FeedMode, Promise<CachedFeedBundle>>();

async function computeFeedBundle(mode: FeedMode): Promise<CachedFeedBundle> {
  const where = mode === "ALL" ? {} : { type: mode };
  const allDbTitles = await prisma.title.findMany({
    where,
    select: PUBLIC_FEED_SELECT,
    orderBy: [{ releaseDate: "desc" }, { createdAt: "desc" }],
  });

  const titles = allDbTitles.map((row) =>
    toPublicCardTitle(row, { includeCompactSeasons: true })
  );
  const feed = buildHomeFeed(titles);

  let tonightsPicks: PublicTitleDTO[] = [];
  let tonightsTotal = 0;
  if (mode === "ALL") {
    const candidates = titles
      .filter((t) => !t.isUpcoming && t.foundersCutScore >= 3.5)
      .sort((a, b) => {
        if (Math.abs(b.foundersCutScore - a.foundersCutScore) > 1e-6) {
          return b.foundersCutScore - a.foundersCutScore;
        }
        return getReleaseTimestamp(b) - getReleaseTimestamp(a);
      });
    tonightsTotal = candidates.length;
    tonightsPicks = candidates.slice(0, 24);
  }

  return {
    feed,
    totalCount: titles.length,
    tonightsPicks,
    tonightsTotal,
    builtAt: Date.now(),
  };
}

/**
 * Returns a 60-second cached Home/Movies/TV feed bundle with single-flight coalescing
 * so concurrent requests never stampede PostgreSQL.
 */
export async function getCachedFeedBundle(mode: FeedMode): Promise<CachedFeedBundle> {
  const now = Date.now();
  const cached = cacheStore.get(mode);
  if (cached && now - cached.builtAt < FEED_CACHE_TTL_MS) {
    return cached;
  }

  const existingPromise = inflightBuilds.get(mode);
  if (existingPromise) {
    return existingPromise;
  }

  const promise = computeFeedBundle(mode)
    .then((bundle) => {
      cacheStore.set(mode, bundle);
      return bundle;
    })
    .finally(() => {
      inflightBuilds.delete(mode);
    });

  inflightBuilds.set(mode, promise);
  return promise;
}

/**
 * Immediately clears all cached Home/Movies/TV feed bundles after a review or title write.
 */
export function invalidateFeedCache(): void {
  cacheStore.clear();
}
