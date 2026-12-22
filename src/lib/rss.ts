import type { MediaType } from "./scoring";

export type RssSourceKey = "IGN" | "INDIAN_EXPRESS" | "BOLLYWOOD_HUNGAMA";

export interface RssReviewItem {
  id: string;
  source: RssSourceKey;
  sourceLabel: string;
  headline: string;
  cleanTitle: string;
  suggestedType: MediaType;
  link: string;
  publishedAt: string | null;
  excerpt: string;
  extractedScore: number | null;
  extractedMax: number | null;
}

const IGN_FEEDS: Array<{ url: string; fallbackType: MediaType }> = [
  { url: "https://feeds.feedburner.com/ign/movies-articles", fallbackType: "MOVIE" },
  { url: "https://feeds.feedburner.com/ign/tv-articles", fallbackType: "TV_SERIES" },
];

const INDIAN_EXPRESS_REVIEWS_URL =
  "https://indianexpress.com/section/entertainment/movie-review/feed/";

const BOLLYWOOD_HUNGAMA_FEED_URL = "https://www.bollywoodhungama.com/feed/";

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#8217;|&#39;|&apos;/g, "'")
    .replace(/&#8216;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&#8211;|&#8212;/g, "-")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getTag(xmlBlock: string, tag: string): string {
  const match = xmlBlock.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return match ? decodeHtmlEntities(match[1]) : "";
}

function parseRssXml(xml: string) {
  const matches = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)];
  return matches.map((m) => {
    const block = m[1];
    const title = getTag(block, "title");
    const link = getTag(block, "link");
    const pubDate = getTag(block, "pubDate");
    const description = getTag(block, "description");
    const categories = [
      ...block.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/gi),
    ].map((c) => decodeHtmlEntities(c[1]).toLowerCase());

    let publishedAt: string | null = null;
    if (pubDate) {
      const parsed = Date.parse(pubDate);
      if (!Number.isNaN(parsed)) {
        publishedAt = new Date(parsed).toISOString();
      }
    }

    return { title, link, publishedAt, description, categories };
  });
}

export function extractCleanTitle(
  headline: string,
  source: RssSourceKey
): { cleanTitle: string; suggestedType: MediaType } {
  const lower = headline.toLowerCase();
  const isTv =
    /\b(season\s+\d+|episode\s+\d+|episodes\s+\d+|finale\s+review|premiere\s+review|series\s+review|web\s+series)\b/i.test(
      lower
    );
  const suggestedType: MediaType = isTv ? "TV_SERIES" : "MOVIE";

  let cleaned = headline.trim();

  if (source === "INDIAN_EXPRESS" || source === "BOLLYWOOD_HUNGAMA") {
    // e.g. "Avengers Doomsday movie review: Robert Downey Jr returns..."
    const beforeColon = cleaned.split(":")[0] || cleaned;
    cleaned = beforeColon
      .replace(/\b(movie|film|web\s+series|series|ott)?\s*review\b.*$/i, "")
      .replace(/^['"‘“]+|['"’”]+$/g, "")
      .trim();
  } else {
    // IGN: "Percy Jackson and the Olympians Season 3 Finale Review" or "Dune: Part Three Review"
    cleaned = cleaned
      .replace(/\bSeason\s+\d+.*$/i, "")
      .replace(/\bEpisode[s]?\s+\d+.*$/i, "")
      .replace(/\b(Premiere|Finale|Midseason|Spoiler-Free)?\s*Review\b.*$/i, "")
      .replace(/[-–—:]\s*$/, "")
      .trim();
  }

  return {
    cleanTitle: cleaned || headline.trim(),
    suggestedType,
  };
}

async function fetchTextSafe(url: string, timeoutMs = 8000): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "theCineMontage-RSS/1.0 (+https://thecinemontage.com)",
        Accept: "application/rss+xml, application/xml, text/xml, text/html, */*",
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Reads standard public schema.org JSON-LD reviewRating (e.g. 3.5 / 5) from
 * an Indian Express movie review page. Never bypasses access controls.
 */
export async function fetchSchemaOrgRating(
  articleUrl: string
): Promise<{ score: number; max: number } | null> {
  const html = await fetchTextSafe(articleUrl, 6000);
  if (!html) return null;

  const ratingMatch = html.match(/"ratingValue"\s*:\s*"?([0-9]+(?:\.[0-9]+)?)"?/);
  if (!ratingMatch) return null;

  const score = Number(ratingMatch[1]);
  if (Number.isNaN(score) || score <= 0) return null;

  const bestMatch = html.match(/"bestRating"\s*:\s*"?([0-9]+(?:\.[0-9]+)?)"?/);
  const max = bestMatch ? Number(bestMatch[1]) : 5;
  const safeMax = !Number.isNaN(max) && max > 0 ? max : 5;

  const normalizedOutOf5 = Number(((score / safeMax) * 5).toFixed(2));
  return {
    score: Math.min(5, Math.max(0, normalizedOutOf5)),
    max: 5,
  };
}

export async function fetchRssReviewRadar(options?: {
  sources?: RssSourceKey[];
  maxAgeHours?: number;
  fetchIndianExpressRatings?: boolean;
  maxItemsPerSource?: number;
}): Promise<RssReviewItem[]> {
  const sources = options?.sources ?? [
    "IGN",
    "INDIAN_EXPRESS",
    "BOLLYWOOD_HUNGAMA",
  ];
  const maxAgeMs = options?.maxAgeHours
    ? options.maxAgeHours * 60 * 60 * 1000
    : null;
  const fetchIeRatings = options?.fetchIndianExpressRatings ?? true;
  const maxPerSource = options?.maxItemsPerSource ?? 12;
  const nowMs = Date.now();

  const results: RssReviewItem[] = [];
  const seenLinks = new Set<string>();

  const isRecentEnough = (iso: string | null) => {
    if (!maxAgeMs || !iso) return true;
    const t = Date.parse(iso);
    if (Number.isNaN(t)) return true;
    return nowMs - t <= maxAgeMs;
  };

  // 1. IGN Movies & TV Reviews
  if (sources.includes("IGN")) {
    const ignXmls = await Promise.all(
      IGN_FEEDS.map(async (f) => ({
        fallbackType: f.fallbackType,
        xml: await fetchTextSafe(f.url),
      }))
    );

    let count = 0;
    for (const feed of ignXmls) {
      if (!feed.xml) continue;
      for (const item of parseRssXml(feed.xml)) {
        if (count >= maxPerSource) break;
        if (!item.title || !item.link || seenLinks.has(item.link)) continue;
        if (!/\breview\b/i.test(item.title)) continue;
        if (!isRecentEnough(item.publishedAt)) continue;

        seenLinks.add(item.link);
        const extracted = extractCleanTitle(item.title, "IGN");
        results.push({
          id: `ign:${item.link}`,
          source: "IGN",
          sourceLabel: "IGN",
          headline: item.title,
          cleanTitle: extracted.cleanTitle,
          suggestedType:
            extracted.suggestedType === "TV_SERIES"
              ? "TV_SERIES"
              : feed.fallbackType,
          link: item.link,
          publishedAt: item.publishedAt,
          excerpt: item.description.slice(0, 180),
          extractedScore: null,
          extractedMax: 10,
        });
        count += 1;
      }
    }
  }

  // 2. Indian Express Movie Reviews (Bollywood + South Indian + Hollywood)
  if (sources.includes("INDIAN_EXPRESS")) {
    const ieXml = await fetchTextSafe(INDIAN_EXPRESS_REVIEWS_URL);
    if (ieXml) {
      const ieCandidates = parseRssXml(ieXml)
        .filter(
          (item) =>
            Boolean(item.title) &&
            Boolean(item.link) &&
            !seenLinks.has(item.link) &&
            isRecentEnough(item.publishedAt)
        )
        .slice(0, maxPerSource);

      const enriched = await Promise.all(
        ieCandidates.map(async (item) => {
          seenLinks.add(item.link);
          const extracted = extractCleanTitle(item.title, "INDIAN_EXPRESS");
          const rating = fetchIeRatings
            ? await fetchSchemaOrgRating(item.link)
            : null;
          return {
            id: `ie:${item.link}`,
            source: "INDIAN_EXPRESS" as const,
            sourceLabel: "Indian Express",
            headline: item.title,
            cleanTitle: extracted.cleanTitle,
            suggestedType: extracted.suggestedType,
            link: item.link,
            publishedAt: item.publishedAt,
            excerpt: item.description.slice(0, 180),
            extractedScore: rating?.score ?? null,
            extractedMax: 5,
          };
        })
      );

      results.push(...enriched);
    }
  }

  // 3. Bollywood Hungama (filtered to review headlines)
  if (sources.includes("BOLLYWOOD_HUNGAMA")) {
    const bhXml = await fetchTextSafe(BOLLYWOOD_HUNGAMA_FEED_URL);
    if (bhXml) {
      let count = 0;
      for (const item of parseRssXml(bhXml)) {
        if (count >= maxPerSource) break;
        if (!item.title || !item.link || seenLinks.has(item.link)) continue;
        const isReview =
          /\breview\b/i.test(item.title) ||
          item.categories.some((c) => c.includes("review"));
        if (!isReview) continue;
        if (!isRecentEnough(item.publishedAt)) continue;

        seenLinks.add(item.link);
        const extracted = extractCleanTitle(item.title, "BOLLYWOOD_HUNGAMA");
        results.push({
          id: `bh:${item.link}`,
          source: "BOLLYWOOD_HUNGAMA",
          sourceLabel: "Bollywood Hungama",
          headline: item.title,
          cleanTitle: extracted.cleanTitle,
          suggestedType: extracted.suggestedType,
          link: item.link,
          publishedAt: item.publishedAt,
          excerpt: item.description.slice(0, 180),
          extractedScore: null,
          extractedMax: 5,
        });
        count += 1;
      }
    }
  }

  // Sort newest first
  results.sort((a, b) => {
    const ta = a.publishedAt ? Date.parse(a.publishedAt) : 0;
    const tb = b.publishedAt ? Date.parse(b.publishedAt) : 0;
    return tb - ta;
  });

  return results;
}
