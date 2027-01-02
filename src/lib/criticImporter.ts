import { prisma } from "./prisma";
import { isValidSteppedScore, snapToSteppedScale, type MediaType } from "./scoring";
import { parseStoredSeasons } from "./seasons";
import { extractSafeUrls } from "./critics";
import { recalculateTitleScores } from "./recalculateScores";

export interface ScannedRawPost {
  sourceUrl: string;
  rawTitle: string;
  extractedTitle: string;
  inferredType: MediaType | null;
  seasonNumber: number;
  isSpoilerVariant: boolean;
  releaseYearHint: number | null;
  publishedAt: string | null;
  originalRating: string | null;
  convertedScore: number | null;
  excerpt: string;
}

export interface MatchedImportCandidate extends ScannedRawPost {
  titleId: string;
  titleSlug: string;
  matchedTitle: string;
  matchedType: MediaType;
  matchedReleaseYear: number;
  matchedPosterUrl: string;
  matchedIsUpcoming: boolean;
  effectiveSeasonNumber: number;
  matchConfidence: "EXACT" | "HIGH";
  alreadyImported: boolean;
  existingScore: number | null;
}

export interface UnmatchedImportCandidate extends ScannedRawPost {
  alreadyQueued: boolean;
}

export interface CriticFeedScanResult {
  normalizedSiteUrl: string;
  feedSource: string;
  categoriesUsed: string[];
  scannedPostsCount: number;
  totalAvailableOnSite: number | null;
  rangeStart: number;
  rangeEnd: number;
  matched: MatchedImportCandidate[];
  unmatched: UnmatchedImportCandidate[];
  skippedNonScreenCount: number;
}

const USER_AGENT =
  "Mozilla/5.0 (compatible; theCineMontage-CriticImporter/1.0; +https://thecinemontage.com)";

const NON_SCREEN_KEYWORDS = [
  "book review",
  "comic review",
  "comics review",
  "graphic novel",
  "novel review",
  "game review",
  "video game",
  "board game",
  "concert review",
  "album review",
  "product review",
  "travel review",
  "podcast review",
  "toy review",
  "merch review",
  "ost review",
  "soundtrack review",
  "issue #",
  "chapter ",
  "media appearance:",
  "quoted on coverage",
  "quoted on streaming",
];

const NON_SCREEN_CATEGORY_SLUGS =
  /(book|comic|game|gaming|concert|music|album|product|travel|podcast|merch|toy|collectible|news|rumor|exclusive|editorial|interview|list|trailer|box-office)/i;

const ALWAYS_BLOCKED_DOMAINS = new Set([
  // Aggregators & databases (never valid for whole-site scraping; personal Letterboxd profiles are handled separately via strict username RSS scope)
  "rottentomatoes.com",
  "imdb.com",
  "metacritic.com",
  "themoviedb.org",
  "wikipedia.org",
  "fandom.com",
  "thecinemontage.com",
  // Social networks & link trees
  "youtube.com",
  "youtu.be",
  "twitter.com",
  "x.com",
  "instagram.com",
  "tiktok.com",
  "facebook.com",
  "threads.net",
  "bsky.app",
  "reddit.com",
  "linkedin.com",
  "linktr.ee",
]);

const LETTERBOXD_RESERVED_PATHS = new Set([
  "films",
  "film",
  "lists",
  "list",
  "members",
  "journal",
  "pro",
  "patron",
  "about",
  "settings",
  "sign-in",
  "create-account",
  "search",
  "activity",
  "actor",
  "director",
  "studio",
  "review",
  "reviews",
  "tag",
  "tags",
  "year",
  "decade",
  "genre",
  "country",
  "language",
  "feed",
  "rss",
  "contact",
  "legal",
  "apps",
]);

function extractLetterboxdUsername(url: URL): string | null {
  const host = normalizeHost(url.hostname);
  if (host !== "letterboxd.com") return null;
  const firstSeg = url.pathname
    .split("/")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)[0];
  if (!firstSeg || !/^[a-z0-9_-]{2,40}$/.test(firstSeg)) return null;
  if (LETTERBOXD_RESERVED_PATHS.has(firstSeg)) return null;
  return firstSeg;
}

// Major corporate press / trade outlets: whole-domain scanning is blocked,
// but an Approved Freelance Critic's exact personal author page
// (e.g. outlet.com/author/their-name/) IS allowed when verified on their application!
const CORPORATE_PRESS_DOMAINS = new Set([
  "ign.com",
  "variety.com",
  "hollywoodreporter.com",
  "deadline.com",
  "indiewire.com",
  "collider.com",
  "screenrant.com",
  "cbr.com",
  "comicbook.com",
  "movieweb.com",
  "empireonline.com",
  "rogerebert.com",
  "rollingstone.com",
  "nytimes.com",
  "theguardian.com",
  "bbc.com",
  "bbc.co.uk",
  "forbes.com",
  "gamespot.com",
  "polygon.com",
  "kotaku.com",
  "ew.com",
  "vanityfair.com",
  "vulture.com",
  "avclub.com",
  "slashfilm.com",
  "thewrap.com",
  "thedailybeast.com",
]);

const AUTHOR_PATH_REGEX =
  /^\/(author|writer|writers|staff|by|contributor|contributors|critic|critics)\/([a-z0-9._-]+)/i;

export interface ApprovedImportScope {
  kind: "DOMAIN" | "AUTHOR_PATH";
  host: string;
  pathPrefix?: string;
  label: string;
  suggestedUrl: string;
}

function normalizeHost(hostname: string): string {
  return hostname.toLowerCase().replace(/^www\./, "").trim();
}

function matchesDomainSet(host: string, set: Set<string>): boolean {
  return Array.from(set).some(
    (d) => host === d || host.endsWith(`.${d}`)
  );
}

/**
 * Extracts verified import scopes from a CriticApplication's portfolioLinks:
 * - Owned sites / blogs / Substacks -> full DOMAIN scope (e.g. "thecosmiccircus.com")
 * - Freelancer personal author URLs -> strict AUTHOR_PATH scope (e.g. "variety.com/author/jane-doe")
 * - Aggregators & socials (RT, IMDb, Letterboxd, YouTube, X) -> always excluded
 * - Whole corporate press domains (IGN, Variety, Collider, etc.) -> blocked unless an exact /author/<slug> URL was approved
 */
export function extractVerifiedImportScopes(portfolioLinks: string): ApprovedImportScope[] {
  const scopesByKey = new Map<string, ApprovedImportScope>();
  const urls = extractSafeUrls(portfolioLinks, 20);

  for (const raw of urls) {
    try {
      const parsed = new URL(raw);
      const host = normalizeHost(parsed.hostname);
      if (!host || !host.includes(".")) continue;
      if (matchesDomainSet(host, ALWAYS_BLOCKED_DOMAINS)) continue;

      // Personal Letterboxd profile URL (e.g. https://letterboxd.com/username/) -> strict per-user RSS scope!
      // Bare letterboxd.com or generic paths like /films/ are rejected.
      if (host === "letterboxd.com" || host.endsWith(".letterboxd.com")) {
        const lbUser = extractLetterboxdUsername(parsed);
        if (!lbUser) continue;
        const pathPrefix = `/${lbUser}`;
        const label = `letterboxd.com/${lbUser}`;
        const key = `AUTHOR:${label}`;
        if (!scopesByKey.has(key)) {
          scopesByKey.set(key, {
            kind: "AUTHOR_PATH",
            host: "letterboxd.com",
            pathPrefix,
            label,
            suggestedUrl: `https://letterboxd.com/${lbUser}/rss/`,
          });
        }
        continue;
      }

      const authorMatch = parsed.pathname.match(AUTHOR_PATH_REGEX);
      if (authorMatch) {
        const segment = authorMatch[1].toLowerCase();
        const slug = authorMatch[2].toLowerCase();
        const pathPrefix = `/${segment}/${slug}`;
        const label = `${host}${pathPrefix}`;
        const key = `AUTHOR:${label}`;
        if (!scopesByKey.has(key)) {
          scopesByKey.set(key, {
            kind: "AUTHOR_PATH",
            host,
            pathPrefix,
            label,
            suggestedUrl: `https://${host}${pathPrefix}/`,
          });
        }
        continue;
      }

      if (matchesDomainSet(host, CORPORATE_PRESS_DOMAINS)) continue;

      const key = `DOMAIN:${host}`;
      if (!scopesByKey.has(key)) {
        scopesByKey.set(key, {
          kind: "DOMAIN",
          host,
          label: host,
          suggestedUrl: `https://${host}`,
        });
      }
    } catch {
      continue;
    }
  }

  return Array.from(scopesByKey.values());
}

export function extractVerifiedImportDomains(portfolioLinks: string): string[] {
  return extractVerifiedImportScopes(portfolioLinks).map((s) => s.label);
}

/**
 * Returns the verified personal domains and/or freelancer author-page scopes
 * approved on this critic's CriticApplication.
 */
export async function getApprovedCriticScopes(userId: string): Promise<ApprovedImportScope[]> {
  const apps = await prisma.criticApplication.findMany({
    where: { userId, status: "APPROVED" },
    orderBy: { updatedAt: "desc" },
    select: { portfolioLinks: true },
  });

  const byKey = new Map<string, ApprovedImportScope>();
  for (const app of apps) {
    for (const s of extractVerifiedImportScopes(app.portfolioLinks)) {
      const key = `${s.kind}:${s.label}`;
      if (!byKey.has(key)) byKey.set(key, s);
    }
  }
  return Array.from(byKey.values());
}

export async function getApprovedCriticDomains(userId: string): Promise<string[]> {
  const scopes = await getApprovedCriticScopes(userId);
  return scopes.map((s) => s.label);
}

/**
 * Validates whether a scan URL (forArticleLink = false) or published article URL
 * (forArticleLink = true) is permitted under this critic's approved scopes.
 */
export function isUrlAllowedForScopes(
  url: URL,
  scopes: ApprovedImportScope[],
  forArticleLink = false
): boolean {
  if (scopes.length === 0) return false;
  const host = normalizeHost(url.hostname);
  const pathLower = url.pathname.toLowerCase().replace(/\/+$/, "");

  return scopes.some((scope) => {
    const hostOk = host === scope.host || host.endsWith(`.${scope.host}`);
    if (!hostOk) return false;

    if (scope.kind === "DOMAIN") return true;

    // AUTHOR_PATH scope:
    // - For Letterboxd personal profiles, BOTH feed URLs and individual review links must stay under /<username>/!
    // - For freelance outlets, feed URLs stay strictly inside /author/<slug>, while individual articles live on scope.host.
    const prefix = (scope.pathPrefix ?? "").toLowerCase().replace(/\/+$/, "");
    if (scope.host === "letterboxd.com") {
      return Boolean(prefix) && (pathLower === prefix || pathLower.startsWith(`${prefix}/`));
    }
    if (forArticleLink) return true;
    return Boolean(prefix) && (pathLower === prefix || pathLower.startsWith(`${prefix}/`));
  });
}

export function isUrlAllowedForDomains(
  url: URL,
  allowedDomains: string[]
): boolean {
  if (allowedDomains.length === 0) return false;
  const host = normalizeHost(url.hostname);
  return allowedDomains.some(
    (allowed) => host === allowed || host.endsWith(`.${allowed}`)
  );
}

/**
 * Normalizes an article URL for cross-critic duplicate claim protection
 * (strips protocol variance, www., trailing slash, and tracking query params).
 */
export function normalizeCanonicalArticleUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim());
    const host = normalizeHost(u.hostname);
    const pathname = u.pathname.replace(/\/+$/, "") || "/";
    // Keep non-tracking query params if any (e.g. ?p=123), drop utm_* / fbclid / ref
    const cleanParams = new URLSearchParams();
    u.searchParams.forEach((v, k) => {
      if (!/^(utm_|fbclid|gclid|ref|source|mc_)/i.test(k)) {
        cleanParams.append(k, v);
      }
    });
    const qs = cleanParams.toString();
    return `https://${host}${pathname}${qs ? `?${qs}` : ""}`.toLowerCase();
  } catch {
    return rawUrl.trim().toLowerCase().replace(/\/+$/, "");
  }
}

const MOVIE_CATEGORY_SLUGS = /(movie|film|cinema).*review|review.*(movie|film|cinema)/i;
const TV_CATEGORY_SLUGS = /(tv|series|television|streaming|show|specials).*review|review.*(tv|series|show)/i;

export function validateSafeExternalUrl(rawInput: string): URL {
  let trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error("Please enter your website or reviews feed URL.");
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Please enter a valid website URL (e.g. https://thecosmiccircus.com).");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Only http:// and https:// URLs are supported.");
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    !host.includes(".") ||
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    /^0\./.test(host) ||
    host === "::1" ||
    host.startsWith("[")
  ) {
    throw new Error("Private or local network URLs cannot be scanned.");
  }

  return parsed;
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&#8216;|&#8217;|&lsquo;|&rsquo;/gi, "'")
    .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/gi, '"')
    .replace(/&#8211;|&ndash;/gi, "–")
    .replace(/&#8212;|&mdash;/gi, "—")
    .replace(/&#8230;|&hellip;/gi, "…")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function stripHtml(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/\[\/?[a-z0-9_-]+[^\]]*\]/gi, " ") // Strip WordPress shortcodes
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();
}

export function buildShortExcerpt(
  excerptHtml: string,
  contentHtml: string,
  maxChars = 270
): string {
  let clean = stripHtml(excerptHtml || "");
  // Remove common WordPress "Continue reading" / "[...]" tails
  clean = clean
    .replace(/\s*\[\s*(?:…|\.\.\.)\s*\]\s*$/g, "")
    .replace(/\s*(?:Continue reading|Read more).*$/i, "")
    .trim();

  if (clean.length < 40 && contentHtml) {
    // Grab the first substantial paragraph from content HTML
    const pMatches = contentHtml.match(/<p[^>]*>[\s\S]*?<\/p>/gi) ?? [];
    for (const p of pMatches) {
      const text = stripHtml(p);
      if (text.length >= 60 && !/^(film title|movie title|director|cast|score|rating|release date)\s*:/i.test(text)) {
        clean = text;
        break;
      }
    }
    if (clean.length < 40) {
      clean = stripHtml(contentHtml);
    }
  }

  if (clean.length <= maxChars) return clean;

  // Prefer snapping cleanly at a sentence boundary within [140, maxChars]
  const slice = clean.slice(0, maxChars);
  const sentenceEnd = Math.max(
    slice.lastIndexOf(". "),
    slice.lastIndexOf("! "),
    slice.lastIndexOf("? ")
  );
  if (sentenceEnd >= 130) {
    return slice.slice(0, sentenceEnd + 1).trim();
  }

  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace > 100 ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[,;:\-–—]+$/, "").trim()}…`;
}

/**
 * Extracts a numeric or letter-grade rating from review HTML/text and converts it
 * accurately onto theCineMontage's 21-point stepped 0–5 scale.
 */
export function extractRatingFromPost(
  rawTitle: string,
  contentHtml: string,
  categories?: string[]
): { originalRating: string; convertedScore: number } | null {
  // 0. Dedicated RSS/CMS rating category tags (e.g. Squarespace "<category>3 STARS</category>", "4.5 STARS", "4/5")
  if (Array.isArray(categories) && categories.length > 0) {
    for (const rawCat of categories) {
      const cat = decodeHtmlEntities(rawCat).trim();
      const catStar = cat.match(
        /^(\d(?:\.\d{1,2})?)\s*(?:(?:out\s*of|\/)\s*5\s*)?stars?$/i
      );
      if (catStar) {
        const val = parseFloat(catStar[1]);
        if (Number.isFinite(val) && val >= 0 && val <= 5) {
          return {
            originalRating: `${val} / 5 stars`,
            convertedScore: snapToSteppedScale(val),
          };
        }
      }
      const catFrac = cat.match(/^(\d(?:\.\d{1,2})?)\s*\/\s*(5|4|10)$/);
      if (catFrac) {
        const val = parseFloat(catFrac[1]);
        const max = parseInt(catFrac[2], 10);
        if (Number.isFinite(val) && val >= 0 && val <= max) {
          const scaled = max === 5 ? val : max === 4 ? (val / 4) * 5 : val / 2;
          return {
            originalRating: `${val} / ${max}`,
            convertedScore: snapToSteppedScale(scaled),
          };
        }
      }
    }
  }

  const combinedText = `${decodeHtmlEntities(rawTitle)}\n${stripHtml(contentHtml)}`;

  // 1. Cosmic Circus & Star badge alt text / image filename patterns
  // e.g. alt="... 3.5 stars rating ...", alt="4.5 stars out of 5 stars ...",
  // or "3-5-stars-review-score.png" / "4-5-stars-movie-show-rating.png"
  const altStarMatch = contentHtml.match(
    /(\d(?:\.\d)?)\s*stars?\s*(?:rating|out\s*of\s*5)/i
  );
  if (altStarMatch) {
    const val = parseFloat(altStarMatch[1]);
    if (Number.isFinite(val) && val >= 0 && val <= 5) {
      return {
        originalRating: `${val} / 5 stars`,
        convertedScore: snapToSteppedScale(val),
      };
    }
  }

  const imgBadgeMatch = contentHtml.match(
    /\/(\d)(?:-(\d))?-stars?-(?:review-score|movie-show-rating|rating)\.(?:png|jpe?g|webp)/i
  );
  if (imgBadgeMatch) {
    const val = parseFloat(
      imgBadgeMatch[2] ? `${imgBadgeMatch[1]}.${imgBadgeMatch[2]}` : imgBadgeMatch[1]
    );
    if (Number.isFinite(val) && val >= 0 && val <= 5) {
      return {
        originalRating: `${val} / 5 stars`,
        convertedScore: snapToSteppedScale(val),
      };
    }
  }

  // 2. Explicit "Score: X out of 5 stars" or "Rating: X/5" (require score label OR "stars" so random prose like "2 out of 5 movies" never false-matches!)
  const outOf5 = combinedText.match(
    /(?:\b(?:reviewer['’]?s?\s+)?(?:score|rating|verdict|grade)\s*:?\s*(\d(?:\.\d{1,2})?)\s*(?:out of|\/)\s*5(?:\s*stars?)?|\b(\d(?:\.\d{1,2})?)\s*(?:out of|\/)\s*5\s*stars?)\b/i
  );
  if (outOf5) {
    const val = parseFloat(outOf5[1] ?? outOf5[2]);
    if (Number.isFinite(val) && val >= 0 && val <= 5) {
      return {
        originalRating: `${val} / 5`,
        convertedScore: snapToSteppedScale(val),
      };
    }
  }

  // 2b. Explicit headline/divider star callout (e.g. "SPIDER-MAN— 4 STARS", "AVENGERS-- 5 STARS", "Rating: 3.5 stars")
  const dashStars = combinedText.match(
    /(?:--|—|–|\b(?:score|rating|verdict)\s*:)\s*(\d(?:\.\d{1,2})?)\s*stars?\b/i
  );
  if (dashStars) {
    const val = parseFloat(dashStars[1]);
    if (Number.isFinite(val) && val >= 0 && val <= 5) {
      return {
        originalRating: `${val} / 5 stars`,
        convertedScore: snapToSteppedScale(val),
      };
    }
  }

  // 2c. Explicit platform rating summaries inside review pages
  // e.g. "Letterboxd (2.5/5)", "Imdb.com (5/10)", "TMDB.com (5/10)", "Metacritic (6/10)"
  const platformOutOf5 = combinedText.match(
    /\b(?:Letterboxd|Rotten\s*Tomatoes|CineMontage)\s*\(\s*(\d(?:\.\d{1,2})?)\s*\/\s*5\s*\)/i
  );
  if (platformOutOf5) {
    const val = parseFloat(platformOutOf5[1]);
    if (Number.isFinite(val) && val >= 0 && val <= 5) {
      return {
        originalRating: `${val} / 5`,
        convertedScore: snapToSteppedScale(val),
      };
    }
  }

  const platformOutOf10 = combinedText.match(
    /\b(?:IMDb(?:\.com)?|TMDB(?:\.com)?|Metacritic)\s*\(\s*(\d(?:\.\d{1,2})?|10(?:\.0)?)\s*\/\s*10\s*\)/i
  );
  if (platformOutOf10) {
    const val = parseFloat(platformOutOf10[1]);
    if (Number.isFinite(val) && val >= 0 && val <= 10) {
      return {
        originalRating: `${val} / 10`,
        convertedScore: snapToSteppedScale(val / 2),
      };
    }
  }

  // 3. Explicit X/10 or "X out of 10"
  const outOf10 = combinedText.match(
    /\b(?:score|rating|verdict|grade)\s*:?\s*(\d(?:\.\d{1,2})?|10(?:\.0)?)\s*(?:out of|\/)\s*10\b/i
  );
  if (outOf10) {
    const val = parseFloat(outOf10[1]);
    if (Number.isFinite(val) && val >= 0 && val <= 10) {
      return {
        originalRating: `${val} / 10`,
        convertedScore: snapToSteppedScale(val / 2),
      };
    }
  }

  // 4. Classic newspaper 4-star scale (numeric OR spelled-out English words, e.g. "Three-and-a-half out of four stars", "Two out of four stars", "3.5 out of 4 stars")
  const outOf4 = combinedText.match(
    /(?:\b(?:score|rating|verdict)\s*:\s*(\d(?:\.\d{1,2})?)\s*(?:out of|\/)\s*4(?:\s*stars?)?|\b(\d(?:\.\d{1,2})?)\s*(?:out of|\/)\s*(?:4|four)\s*stars?)\b/i
  );
  if (outOf4) {
    const val = parseFloat(outOf4[1] ?? outOf4[2]);
    if (Number.isFinite(val) && val >= 0 && val <= 4) {
      return {
        originalRating: `${val} / 4 stars`,
        convertedScore: snapToSteppedScale((val / 4) * 5),
      };
    }
  }

  // 4b. Spelled-out English star prose (e.g. "Two out of four stars", "Three-and-a-half out of four stars", "Four and a half out of five stars", "Half a star out of four")
  const wordStarMatch = combinedText.match(
    /\b(zero|a\s+half|half(?:\s+a\s+star)?|one|two|three|four|five)(?:(?:\s*[-\s]\s*and\s*[-\s]\s*a\s*[-\s]\s*half))?\s+out\s+of\s+(four|five|4|5)(?:\s*stars?)?\b/i
  );
  if (wordStarMatch && /\bstars?\b/i.test(wordStarMatch[0])) {
    const rawPhrase = wordStarMatch[0].toLowerCase();
    const baseWord = wordStarMatch[1].toLowerCase().replace(/\s+/g, " ").trim();
    const wordValues: Record<string, number> = {
      zero: 0,
      half: 0.5,
      "a half": 0.5,
      "half a star": 0.5,
      one: 1,
      two: 2,
      three: 3,
      four: 4,
      five: 5,
    };
    const baseVal = wordValues[baseWord];
    const hasHalf = /and[\s-]+a[\s-]+half/.test(rawPhrase) && baseVal !== 0.5;
    const maxRaw = wordStarMatch[2].toLowerCase();
    const maxScale = maxRaw === "four" || maxRaw === "4" ? 4 : 5;
    if (baseVal !== undefined) {
      const val = baseVal + (hasHalf ? 0.5 : 0);
      if (val >= 0 && val <= maxScale) {
        const scaled = maxScale === 4 ? (val / 4) * 5 : val;
        return {
          originalRating: `${val} / ${maxScale} stars`,
          convertedScore: snapToSteppedScale(scaled),
        };
      }
    }
  }

  // 5. Percentage / 100 scale (e.g. "Rating: 85/100" or "Score: 85%")
  const outOf100 = combinedText.match(
    /\b(?:score|rating|verdict)\s*:?\s*(\d{1,3})\s*(?:\/\s*100|%)/i
  );
  if (outOf100) {
    const val = parseInt(outOf100[1], 10);
    if (Number.isFinite(val) && val >= 0 && val <= 100) {
      return {
        originalRating: `${val} / 100`,
        convertedScore: snapToSteppedScale(val / 20),
      };
    }
  }

  // 6. Letter Grades — require word boundary, explicit colon, and UPPERCASE grade so prose like "upgraded" or "score a" never false-matches!
  const letterMatch = combinedText.match(
    /\b(?:[Gg]rade|[Rr]ating|[Ss]core|[Vv]erdict|GRADE|RATING|SCORE|VERDICT)\s*:\s*([ABCDF][+-]?)(?:\b|(?=\s|$|[.,!]))/
  );
  if (letterMatch) {
    const g = letterMatch[1].toUpperCase();
    const letterMap: Record<string, number> = {
      "A+": 5.0,
      A: 4.5,
      "A-": 4.0,
      "B+": 3.7,
      B: 3.5,
      "B-": 3.0,
      "C+": 2.7,
      C: 2.5,
      "C-": 2.0,
      "D+": 1.7,
      D: 1.3,
      "D-": 1.0,
      F: 0.5,
    };
    if (letterMap[g] !== undefined) {
      return {
        originalRating: `Grade ${g}`,
        convertedScore: snapToSteppedScale(letterMap[g]),
      };
    }
  }

  // 7. Unicode stars (★★★★½ or spaced "★★ ★★ ★")
  const starGlyphs = combinedText.match(/([★⭐](?:\s*[★⭐]){0,4}(?:\s*½)?)/);
  if (starGlyphs) {
    const full = (starGlyphs[1].match(/[★⭐]/g) ?? []).length;
    const half = starGlyphs[1].includes("½") ? 0.5 : 0;
    const total = Math.min(5, full + half);
    if (total > 0) {
      return {
        originalRating: `${total} / 5 stars`,
        convertedScore: snapToSteppedScale(total),
      };
    }
  }

  return null;
}

/**
 * Extracts the clean movie/TV title, optional season number, year hint, and media type
 * from a review article's title + body metadata.
 */
export function extractTitleMetadata(
  rawTitleHtml: string,
  contentHtml: string,
  hintType: MediaType | null
): {
  rawTitle: string;
  extractedTitle: string;
  seasonNumber: number;
  releaseYearHint: number | null;
  inferredType: MediaType | null;
  isSpoilerVariant: boolean;
  directorHint: string | null;
} {
  const rawTitle = decodeHtmlEntities(rawTitleHtml.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

  const isSpoilerVariant = /\bspoilers?\b/i.test(rawTitle);

  // Detect Season N or shorthand "S2 Review" / "S2 Premiere" / "S2 Finale" in headline
  let seasonNumber = 0;
  const seasonMatch =
    rawTitle.match(/\bseason\s+(\d{1,2})\b/i) ??
    rawTitle.match(
      /\bS(\d{1,2})\b(?=\s*(?:review|premiere|finale|recap|ep|episode|:|-|–|—|$))/i
    );
  if (seasonMatch) {
    seasonNumber = parseInt(seasonMatch[1], 10) || 0;
  }

  // Detect explicit 4-digit year in headline (e.g. "(2025)") or opening review lead ("“Elsinore” (2026)")
  let releaseYearHint: number | null = null;
  const parenYear = rawTitle.match(/\((19\d{2}|20\d{2})\)/);
  if (parenYear) {
    releaseYearHint = parseInt(parenYear[1], 10);
  } else if (contentHtml) {
    const leadPlain = decodeHtmlEntities(contentHtml.slice(0, 600).replace(/<[^>]+>/g, " "));
    const leadYear = leadPlain.match(/[“"‘'][^”"’']{1,90}[”"’']\s*\((19\d{2}|20\d{2})\)/);
    if (leadYear) {
      releaseYearHint = parseInt(leadYear[1], 10);
    }
  }

  let inferredType: MediaType | null = hintType;
  if (seasonNumber > 0 || /\b(series|season|episode|miniseries|tv)\b/i.test(rawTitle)) {
    inferredType = "TV_SERIES";
  } else if (/\b(film|movie)\s+review\b/i.test(rawTitle)) {
    inferredType = "MOVIE";
  }

  // Extract explicit Director / Creator metadata if present in post body (prevents same-name collisions like French Alpha vs Hindi Alpha!)
  const dirMatch = contentHtml.match(
    /(?:Director|Directors|Creator|Creators|Showrunner|Directed\s+by)\s*:\s*(?:<[^>]+>\s*)*([^<\n]{2,100})/i
  );
  const directorHint = dirMatch
    ? decodeHtmlEntities(dirMatch[1]).replace(/\s+/g, " ").trim()
    : null;

  // Priority 1: Structured metadata bullet inside post body (very common on Cosmic Circus & indie review sites!)
  // e.g. <li><strong>Film Title: <em>Avengers: Doomsday</em></strong></li>
  const structuredMatch = contentHtml.match(
    /(?:Film|Movie|Series|Show|TV)\s+Title\s*:\s*(?:<[^>]+>\s*)*([^<\n]{2,100})/i
  );
  if (structuredMatch) {
    const labelPrefix = structuredMatch[0].toLowerCase();
    if (labelPrefix.startsWith("series") || labelPrefix.startsWith("show") || labelPrefix.startsWith("tv")) {
      inferredType = "TV_SERIES";
    } else if (labelPrefix.startsWith("film") || labelPrefix.startsWith("movie")) {
      inferredType = "MOVIE";
    }
    const candidate = decodeHtmlEntities(structuredMatch[1])
      .replace(/\s*\(\d{4}\)\s*$/, "")
      .replace(/\s+(?:Season\s+\d+|S\d{1,2}\b).*$/i, "")
      .trim();
    if (candidate.length >= 2) {
      return {
        rawTitle,
        extractedTitle: candidate,
        seasonNumber,
        releaseYearHint,
        inferredType,
        isSpoilerVariant,
        directorHint,
      };
    }
  }

  // Priority 2: Quoted title at the start of the headline: ‘Title’ Review: ... or "Title" Review
  const quotedMatch = rawTitle.match(
    /^[‘’'“”"]([^’'”"]{2,100})[’'”"]/
  );
  if (quotedMatch) {
    const candidate = quotedMatch[1]
      .replace(/\s+Season\s+\d+.*$/i, "")
      .replace(/\s*\(\d{4}\)\s*$/, "")
      .trim();
    if (candidate.length >= 2) {
      return {
        rawTitle,
        extractedTitle: candidate,
        seasonNumber,
        releaseYearHint,
        inferredType,
        isSpoilerVariant,
        directorHint,
      };
    }
  }

  // Priority 2b: Newspaper/column prefix followed by a quoted title
  // e.g. "Movies With Tarek – ‘The Hunger Games: Sunrise on the Reaping’"
  const columnQuotedMatch = rawTitle.match(
    /^[^‘’'“”"]{2,45}\s*[:–—-]\s*[‘’'“”"]([^’'”"]{2,100})[’'”"]/
  );
  if (columnQuotedMatch) {
    const candidate = columnQuotedMatch[1]
      .replace(/\s+Season\s+\d+.*$/i, "")
      .replace(/\s*\(\d{4}\)\s*$/, "")
      .trim();
    if (candidate.length >= 2) {
      return {
        rawTitle,
        extractedTitle: candidate,
        seasonNumber,
        releaseYearHint,
        inferredType,
        isSpoilerVariant,
        directorHint,
      };
    }
  }

  // Priority 3: Strip "Retro Review:" / "Movie Review:" / "Season 1 Review" prefixes/suffixes
  let cleaned = rawTitle
    .replace(/^(?:retro|throwback|classic|movie|film|tv|series|spoiler-free|spoiler|non-spoiler)?\s*review\s*[:–—-]\s*/i, "")
    .replace(/\s*(?:\([^)]*spoiler[^)]*\))?\s*(?:movie|film|tv|series|season\s+\d+|part\s+\d+|episode\s+\d+)?\s*review\b[\s\S]*$/i, "")
    .replace(/\s+season\s+\d+.*$/i, "")
    .replace(/\s*[|–—]\s*.*$/, "")
    .replace(/\s*\(\d{4}\)\s*$/, "")
    .replace(/^[‘'“"]+|[’'”"]+$/g, "")
    .trim();

  if (cleaned.length < 2) {
    cleaned = rawTitle.slice(0, 80);
  }

  return {
    rawTitle,
    extractedTitle: cleaned,
    seasonNumber,
    releaseYearHint,
    inferredType,
    isSpoilerVariant,
    directorHint,
  };
}

function normalizeForMatching(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/['’`´*]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripLeadingArticle(norm: string): string {
  return norm.replace(/^(the|a|an)\s+/, "").trim();
}

function isLikelyNonScreenReview(rawTitle: string, url: string): boolean {
  const hay = `${rawTitle} ${url}`.toLowerCase();
  return NON_SCREEN_KEYWORDS.some((kw) => hay.includes(kw));
}

interface WpCategory {
  id: number;
  name: string;
  slug: string;
  count: number;
}

interface WpPost {
  id: number;
  date?: string;
  link?: string;
  categories?: number[];
  title?: { rendered?: string };
  excerpt?: { rendered?: string };
  content?: { rendered?: string };
}

async function tryFetchWordPressPosts(
  siteUrl: URL,
  maxPosts: number,
  offset = 0
): Promise<{
  posts: Array<{
    link: string;
    date: string | null;
    titleHtml: string;
    excerptHtml: string;
    contentHtml: string;
    hintType: MediaType | null;
  }>;
  categoriesUsed: string[];
  feedSource: string;
  totalAvailable: number | null;
} | null> {
  const origin = siteUrl.origin;

  // Check if user pasted a personal author page URL like /author/jane-doe/
  const authorMatch = siteUrl.pathname.match(AUTHOR_PATH_REGEX);
  if (authorMatch) {
    const authorSlug = authorMatch[2].toLowerCase();
    try {
      const uRes = await fetch(
        `${origin}/wp-json/wp/v2/users?slug=${encodeURIComponent(authorSlug)}`,
        {
          headers: { Accept: "application/json", "User-Agent": USER_AGENT },
          signal: AbortSignal.timeout(8000),
        }
      );
      if (!uRes.ok) return null; // Fall back strictly to <author-url>/feed/ RSS!
      const users = (await uRes.json()) as Array<{ id?: number; name?: string }>;
      const authorId = Array.isArray(users) ? users[0]?.id : undefined;
      if (!authorId) return null;

      const perPage = Math.min(100, maxPosts);
      const startPage = Math.floor(offset / perPage) + 1;
      const pagesNeeded = Math.min(4, Math.ceil(maxPosts / perPage));
      const pageNums = Array.from({ length: pagesNeeded }, (_, i) => startPage + i);
      let totalAvailable: number | null = null;

      const results = await Promise.all(
        pageNums.map(async (page) => {
          try {
            const res = await fetch(
              `${origin}/wp-json/wp/v2/posts?author=${authorId}&per_page=${perPage}&page=${page}&_fields=id,date,link,categories,title,excerpt,content`,
              {
                headers: { Accept: "application/json", "User-Agent": USER_AGENT },
                signal: AbortSignal.timeout(15000),
              }
            );
            if (!res.ok) return [] as WpPost[];
            const totalHdr = Number(res.headers.get("x-wp-total") || "0");
            if (totalHdr > 0) totalAvailable = totalHdr;
            const batch = (await res.json()) as WpPost[];
            return Array.isArray(batch) ? batch : [];
          } catch {
            return [] as WpPost[];
          }
        })
      );

      const collected = results.flat();
      if (collected.length === 0) return null;
      return {
        feedSource: `WordPress Author API (${origin}/${authorMatch[1]}/${authorSlug})`,
        categoriesUsed: [`Author: ${users[0]?.name || authorSlug}`],
        totalAvailable,
        posts: collected.slice(0, maxPosts).map((p) => ({
          link: p.link ?? "",
          date: p.date ?? null,
          titleHtml: p.title?.rendered ?? "",
          excerptHtml: p.excerpt?.rendered ?? "",
          contentHtml: p.content?.rendered ?? "",
          hintType: null,
        })),
      };
    } catch {
      return null;
    }
  }

  // Check if user pasted a WordPress category URL — including NESTED parent/child paths
  // like /category/reviews/movie-reviews/ -> extract the LEAF slug ("movie-reviews")!
  let requestedSlug: string | null = null;
  const catPathMatch = siteUrl.pathname.match(/\/category\/(.+)/i);
  if (catPathMatch) {
    const segments = catPathMatch[1]
      .replace(/\/+(feed|page\/\d+)\/?$/i, "")
      .split("/")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    requestedSlug = segments.length > 0 ? segments[segments.length - 1] : null;
  }

  let categories: WpCategory[] = [];
  try {
    const catUrl = `${origin}/wp-json/wp/v2/categories?per_page=100`;
    const catRes = await fetch(catUrl, {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(9000),
    });
    if (!catRes.ok) return null;
    const json = await catRes.json();
    if (!Array.isArray(json)) return null;
    categories = json as WpCategory[];
  } catch {
    return null;
  }

  const movieCatIds = new Set<number>();
  const tvCatIds = new Set<number>();
  const excludedCatIds: number[] = [];
  const selectedCats: WpCategory[] = [];

  // Identify non-screen categories (books, comics, games, products, travel, concerts) to exclude cleanly
  for (const c of categories) {
    if (NON_SCREEN_CATEGORY_SLUGS.test(`${c.slug} ${c.name}`)) {
      excludedCatIds.push(c.id);
    }
  }

  if (requestedSlug) {
    const exact = categories.find((c) => c.slug.toLowerCase() === requestedSlug);
    if (exact) {
      selectedCats.push(exact);
      if (MOVIE_CATEGORY_SLUGS.test(exact.slug) || MOVIE_CATEGORY_SLUGS.test(exact.name)) {
        movieCatIds.add(exact.id);
      } else if (TV_CATEGORY_SLUGS.test(exact.slug) || TV_CATEGORY_SLUGS.test(exact.name)) {
        tvCatIds.add(exact.id);
      }
    }
  }

  if (selectedCats.length === 0) {
    // Prefer dedicated Movie Reviews + TV Series Reviews categories if the site has them!
    for (const c of categories) {
      if (c.count <= 0) continue;
      const slugAndName = `${c.slug} ${c.name}`;
      if (NON_SCREEN_CATEGORY_SLUGS.test(slugAndName)) continue;

      if (MOVIE_CATEGORY_SLUGS.test(slugAndName)) {
        movieCatIds.add(c.id);
        selectedCats.push(c);
      } else if (TV_CATEGORY_SLUGS.test(slugAndName)) {
        tvCatIds.add(c.id);
        selectedCats.push(c);
      }
    }

    // Fallback: general "reviews" category if no dedicated movie/tv sub-categories exist
    if (selectedCats.length === 0) {
      const genericReview = categories.find(
        (c) => c.count > 0 && /^reviews?$/i.test(c.slug)
      );
      if (genericReview) {
        selectedCats.push(genericReview);
      }
    }
  }

  // WordPress REST API natively supports up to per_page=100; fetching pages in parallel
  // scans 300 posts in ~3–4 seconds instead of timing out sequentially at ~200!
  const perPage = Math.min(100, maxPosts);
  const startPage = Math.floor(offset / perPage) + 1;
  const pagesNeeded = Math.min(4, Math.ceil(maxPosts / perPage));
  const categoryParam =
    selectedCats.length > 0
      ? `&categories=${selectedCats.map((c) => c.id).join(",")}`
      : "";
  const selectedIdSet = new Set(selectedCats.map((c) => c.id));
  const safeExcludeIds = excludedCatIds.filter((id) => !selectedIdSet.has(id));
  const excludeParam =
    safeExcludeIds.length > 0
      ? `&categories_exclude=${safeExcludeIds.join(",")}`
      : "";

  const pageNums = Array.from({ length: pagesNeeded }, (_, i) => startPage + i);
  let totalAvailable: number | null = null;

  const pageResults = await Promise.all(
    pageNums.map(async (page) => {
      try {
        const postsUrl = `${origin}/wp-json/wp/v2/posts?per_page=${perPage}&page=${page}${categoryParam}${excludeParam}&_fields=id,date,link,categories,title,excerpt,content`;
        const res = await fetch(postsUrl, {
          headers: { Accept: "application/json", "User-Agent": USER_AGENT },
          signal: AbortSignal.timeout(16000),
        });
        if (!res.ok) return [] as WpPost[];
        const totalHdr = Number(res.headers.get("x-wp-total") || "0");
        if (totalHdr > 0) totalAvailable = totalHdr;
        const batch = (await res.json()) as WpPost[];
        return Array.isArray(batch) ? batch : [];
      } catch {
        return [] as WpPost[];
      }
    })
  );

  const collected = pageResults.flat();
  if (collected.length === 0) return null;

  return {
    feedSource: `WordPress API (${origin})`,
    categoriesUsed:
      selectedCats.length > 0
        ? selectedCats.map((c) => decodeHtmlEntities(c.name))
        : ["Latest Posts"],
    totalAvailable,
    posts: collected.slice(0, maxPosts).map((p) => {
      const cats = p.categories ?? [];
      let hintType: MediaType | null = null;
      const isMovie = cats.some((id) => movieCatIds.has(id));
      const isTv = cats.some((id) => tvCatIds.has(id));
      if (isMovie && !isTv) hintType = "MOVIE";
      else if (isTv && !isMovie) hintType = "TV_SERIES";

      return {
        link: p.link ?? "",
        date: p.date ?? null,
        titleHtml: p.title?.rendered ?? "",
        excerptHtml: p.excerpt?.rendered ?? "",
        contentHtml: p.content?.rendered ?? "",
        hintType,
      };
    }),
  };
}

function extractXmlTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i");
  const match = block.match(re);
  if (!match) return "";
  return match[1].replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, "$1").trim();
}

function extractXmlCategories(block: string): string[] {
  const matches = Array.from(
    block.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/gi)
  );
  const out: string[] = [];
  for (const m of matches) {
    const raw = m[1].replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, "$1").trim();
    if (raw) out.push(decodeHtmlEntities(raw));
  }
  return out;
}

const NON_CPT_PATH_SEGMENTS = new Set([
  "wp-content",
  "wp-includes",
  "wp-json",
  "wp-admin",
  "category",
  "categories",
  "tag",
  "tags",
  "author",
  "authors",
  "page",
  "feed",
  "rss",
  "search",
  "comments",
  "about",
  "contact",
  "privacy",
  "terms",
  "cdn-cgi",
]);

function isCustomSubpath(siteUrl: URL): boolean {
  const cleanPath = siteUrl.pathname.replace(/\/+$/, "");
  if (!cleanPath || cleanPath === "/") return false;
  if (/^\/category\//i.test(cleanPath)) return false;
  if (AUTHOR_PATH_REGEX.test(cleanPath)) return false;
  return true;
}

async function discoverHtmlRssLinks(siteUrl: URL): Promise<string[]> {
  try {
    const res = await fetch(siteUrl.toString(), {
      headers: {
        Accept: "text/html,application/xhtml+xml",
        "User-Agent": USER_AGENT,
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const html = (await res.text()).slice(0, 180_000);
    const baseHost = normalizeHost(siteUrl.hostname);
    const found: string[] = [];

    // 1. Detect repeated WordPress Custom Post Type links inside a listing page
    // e.g. /quick-cuts-page/ containing 3+ links to /quick-cuts/<slug>/ -> /quick-cuts/feed/
    if (isCustomSubpath(siteUrl)) {
      const cptCounts = new Map<string, Set<string>>();
      const hrefMatches = html.matchAll(/href\s*=\s*["']([^"']+)["']/gi);
      for (const m of hrefMatches) {
        const rawHref = decodeHtmlEntities(m[1]);
        if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("mailto:")) continue;
        try {
          const resolved = new URL(rawHref, siteUrl.origin);
          if (normalizeHost(resolved.hostname) !== baseHost) continue;
          const segs = resolved.pathname
            .split("/")
            .map((s) => s.trim().toLowerCase())
            .filter(Boolean);
          if (segs.length !== 2) continue;
          const [first, second] = segs;
          if (
            !/^[a-z][a-z0-9_-]{2,40}$/.test(first) ||
            NON_CPT_PATH_SEGMENTS.has(first) ||
            /^\d{4}$/.test(first) ||
            second === "feed" ||
            second === "page" ||
            /\.(jpg|jpeg|png|webp|avif|gif|css|js|pdf)$/i.test(second)
          ) {
            continue;
          }
          const set = cptCounts.get(first) ?? new Set<string>();
          set.add(second);
          cptCounts.set(first, set);
        } catch {
          continue;
        }
      }
      const rankedCpts = Array.from(cptCounts.entries())
        .filter(([, slugs]) => slugs.size >= 3)
        .sort((a, b) => b[1].size - a[1].size);
      for (const [cpt] of rankedCpts.slice(0, 2)) {
        const feedUrl = `${siteUrl.origin}/${cpt}/feed/`;
        if (!found.includes(feedUrl)) found.push(feedUrl);
      }
    }

    // 2. Standard <link rel="alternate" type="application/rss+xml"> discovery
    const linkTags = html.match(/<link\b[^>]+>/gi) ?? [];
    for (const tag of linkTags) {
      if (!/rel\s*=\s*["'][^"']*alternate[^"']*["']/i.test(tag)) continue;
      if (!/type\s*=\s*["']application\/(rss|atom)\+xml["']/i.test(tag)) continue;
      const hrefMatch = tag.match(/href\s*=\s*["']([^"']+)["']/i);
      if (!hrefMatch?.[1]) continue;
      try {
        const resolved = new URL(decodeHtmlEntities(hrefMatch[1]), siteUrl.origin);
        if (
          (resolved.protocol === "https:" || resolved.protocol === "http:") &&
          normalizeHost(resolved.hostname) === baseHost &&
          !found.includes(resolved.toString())
        ) {
          // For custom subpaths, skip generic comments/root /feed/ until subpath feeds are checked
          if (
            isCustomSubpath(siteUrl) &&
            /^\/(?:comments\/)?feed\/?$/i.test(resolved.pathname)
          ) {
            continue;
          }
          found.push(resolved.toString());
        }
      } catch {
        continue;
      }
    }
    return found.slice(0, 5);
  } catch {
    return [];
  }
}

interface RawFetchedPost {
  link: string;
  date: string | null;
  titleHtml: string;
  excerptHtml: string;
  contentHtml: string;
  hintType: MediaType | null;
  categories?: string[];
  structuredRating?: { originalRating: string; convertedScore: number } | null;
}

function parseRssXmlBlocks(xml: string, lbUser: string | null): RawFetchedPost[] {
  const blocks = xml.match(/<(?:item|entry)[\s\S]*?<\/(?:item|entry)>/gi) ?? [];
  if (blocks.length === 0) return [];

  const posts: RawFetchedPost[] = [];
  for (const block of blocks) {
    const rawTitleTag = extractXmlTag(block, "title");
    const linkTag =
      extractXmlTag(block, "link") ||
      (block.match(/<link[^>]+href=["']([^"']+)["']/i)?.[1] ?? "");
    const pubDate =
      extractXmlTag(block, "pubDate") ||
      extractXmlTag(block, "published") ||
      extractXmlTag(block, "updated") ||
      null;
    const contentEncoded =
      extractXmlTag(block, "content:encoded") ||
      extractXmlTag(block, "content") ||
      "";
    const description =
      extractXmlTag(block, "description") ||
      extractXmlTag(block, "summary") ||
      "";
    const categories = extractXmlCategories(block);

    if (lbUser) {
      const lbFilmTitle = extractXmlTag(block, "letterboxd:filmTitle");
      const lbFilmYear = extractXmlTag(block, "letterboxd:filmYear");
      const lbRating = extractXmlTag(block, "letterboxd:memberRating");
      if (!lbFilmTitle) continue;
      const cleanDesc = description
        .replace(/^\s*<p>\s*<img[^>]*>\s*<\/p>\s*/i, "")
        .trim();
      const ratingInject = lbRating
        ? `\n<p>Rating: ${lbRating} out of 5 stars</p>`
        : "";
      if (linkTag.trim()) {
        posts.push({
          link: linkTag.trim(),
          date: pubDate,
          titleHtml: lbFilmYear ? `${lbFilmTitle} (${lbFilmYear})` : lbFilmTitle,
          excerptHtml: cleanDesc,
          contentHtml: `${cleanDesc}${ratingInject}`,
          hintType: "MOVIE",
          categories,
        });
      }
      continue;
    }

    if (linkTag.trim() && rawTitleTag.trim()) {
      posts.push({
        link: linkTag.trim(),
        date: pubDate,
        titleHtml: rawTitleTag,
        excerptHtml: description,
        contentHtml: contentEncoded || description,
        hintType: null,
        categories,
      });
    }
  }
  return posts;
}

/**
 * Extracts Schema.org JSON-LD `reviewRating` (e.g. Yoast/RankMath/Elementor review schema)
 * or Elementor widget aria-label star ratings from full raw article HTML BEFORE script tags are stripped.
 */
function findJsonLdReviewRatingInNode(
  node: unknown
): { ratingValue: number; bestRating: number } | null {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const hit = findJsonLdReviewRatingInNode(item);
      if (hit) return hit;
    }
    return null;
  }

  const obj = node as Record<string, unknown>;
  if (obj.reviewRating && typeof obj.reviewRating === "object") {
    const rr = obj.reviewRating as Record<string, unknown>;
    const rawVal = rr.ratingValue;
    const isEmptyVal =
      rawVal === undefined ||
      rawVal === null ||
      (typeof rawVal === "string" && rawVal.trim() === "");
    if (!isEmptyVal) {
      const val = Number(rawVal);
      const best = rr.bestRating !== undefined && rr.bestRating !== "" ? Number(rr.bestRating) : 5;
      const worst = rr.worstRating !== undefined && rr.worstRating !== "" ? Number(rr.worstRating) : 0;
      // Ignore unrated placeholder schema values (e.g. ratingValue: 0 when worstRating is 1 on non-review articles)
      if (
        Number.isFinite(val) &&
        Number.isFinite(best) &&
        best > 0 &&
        best <= 100 &&
        val >= Math.max(0, Number.isFinite(worst) ? worst : 0) &&
        val <= best &&
        !(val === 0 && worst >= 1)
      ) {
        return { ratingValue: val, bestRating: best };
      }
    }
  }

  for (const key of Object.keys(obj)) {
    if (key === "aggregateRating") continue; // Never confuse audience aggregateRating with the critic's own reviewRating!
    const val = obj[key];
    if (val && typeof val === "object") {
      const hit = findJsonLdReviewRatingInNode(val);
      if (hit) return hit;
    }
  }
  return null;
}

export function extractJsonLdReviewRating(
  pageHtml: string
): { originalRating: string; convertedScore: number } | null {
  const scriptMatches = Array.from(
    pageHtml.matchAll(
      /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
    )
  );
  for (const match of scriptMatches) {
    const rawJson = match[1]?.trim();
    if (!rawJson || !rawJson.includes("reviewRating")) continue;
    try {
      const parsed = JSON.parse(rawJson);
      const hit = findJsonLdReviewRatingInNode(parsed);
      if (hit) {
        const scaled = (hit.ratingValue / hit.bestRating) * 5;
        return {
          originalRating: `${hit.ratingValue} / ${hit.bestRating} stars`,
          convertedScore: snapToSteppedScale(scaled),
        };
      }
    } catch {
      // Fallback regex if JSON-LD block has minor unescaped characters
      const rrMatch = rawJson.match(
        /"reviewRating"\s*:\s*\{[^}]{0,300}?"ratingValue"\s*:\s*"?(\d(?:\.\d{1,2})?)"?(?:[^}]{0,200}?"bestRating"\s*:\s*"?(\d(?:\.\d{1,2})?)"?)?/i
      );
      if (rrMatch) {
        const val = parseFloat(rrMatch[1]);
        const best = rrMatch[2] ? parseFloat(rrMatch[2]) : 5;
        if (Number.isFinite(val) && Number.isFinite(best) && best > 0 && val >= 0 && val <= best) {
          return {
            originalRating: `${val} / ${best} stars`,
            convertedScore: snapToSteppedScale((val / best) * 5),
          };
        }
      }
    }
  }

  // Fallback for sites whose TV/feature reviews use Elementor's top star widget without JSON-LD reviewRating:
  // Inspect ONLY the FIRST widget (the article's own header rating). If it's "Rated 0 out of 5", stop immediately
  // so related-post cards further down the page can NEVER false-match an unrated article!
  const firstAriaRating = pageHtml.match(
    /aria-label=["'][^"']*\bRated\s+(\d(?:\.\d{1,2})?)\s+out\s+of\s+(5|4|10)\b[^"']*["']/i
  );
  if (firstAriaRating) {
    const val = parseFloat(firstAriaRating[1]);
    const best = parseFloat(firstAriaRating[2]);
    if (Number.isFinite(val) && Number.isFinite(best) && best > 0 && val > 0 && val <= best) {
      return {
        originalRating: `${val} / ${best} stars`,
        convertedScore: snapToSteppedScale((val / best) * 5),
      };
    }
  }

  return null;
}

function extractMainArticleHtml(pageHtml: string): string {
  // Remove scripts, styles, headers, navs, footers, asides so site chrome never pollutes scores/metadata
  const cleaned = pageHtml
    .replace(/<(head|script|style|noscript|svg|header|nav|footer|aside)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");

  const articleMatch =
    cleaned.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i) ??
    cleaned.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);

  return (articleMatch ? articleMatch[1] : cleaned).slice(0, 120_000);
}

/**
 * When an RSS feed only publishes short excerpts without ratings (e.g. WordPress custom post type feeds),
 * safely fetches each same-host article page in a small concurrency pool to extract the real rating & year metadata.
 */
async function hydrateMissingRatingsFromArticlePages(
  posts: RawFetchedPost[],
  allowedHost: string
): Promise<void> {
  const candidates = posts.filter((p) => {
    try {
      const u = new URL(p.link);
      if (normalizeHost(u.hostname) !== allowedHost) return false;
      if (u.protocol !== "https:" && u.protocol !== "http:") return false;
      const existing = extractRatingFromPost(p.titleHtml, p.contentHtml, p.categories);
      return existing === null;
    } catch {
      return false;
    }
  });

  if (candidates.length === 0) return;

  const toHydrate = candidates.slice(0, 35);
  const CONCURRENCY = 6;
  let idx = 0;

  const worker = async () => {
    while (idx < toHydrate.length) {
      const current = toHydrate[idx++];
      try {
        const res = await fetch(current.link, {
          headers: {
            Accept: "text/html,application/xhtml+xml",
            "User-Agent": USER_AGENT,
          },
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) continue;
        const html = await res.text();
        // Capture Schema.org JSON-LD reviewRating / Elementor star ratings BEFORE script tags are stripped!
        const structured = extractJsonLdReviewRating(html);
        if (structured) {
          current.structuredRating = structured;
        }
        const bodyHtml = extractMainArticleHtml(html);
        if (bodyHtml && bodyHtml.length > current.contentHtml.length) {
          current.contentHtml = bodyHtml;
        }
      } catch {
        // Skip slow/unreachable single post without failing the batch
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, toHydrate.length) }, () => worker())
  );
}

async function tryFetchRssFeedPosts(
  siteUrl: URL,
  maxPosts: number,
  offset = 0
): Promise<{
  posts: RawFetchedPost[];
  categoriesUsed: string[];
  feedSource: string;
  totalAvailable: number | null;
} | null> {
  const lbUser = extractLetterboxdUsername(siteUrl);
  const isAuthorFeed = AUTHOR_PATH_REGEX.test(siteUrl.pathname);
  const customSubpath = !lbUser && !isAuthorFeed && isCustomSubpath(siteUrl);
  const candidates: string[] = [];

  if (lbUser) {
    // STRICT Letterboxd isolation: ONLY fetch this exact verified user's public RSS feed!
    candidates.push(`https://letterboxd.com/${lbUser}/rss/`);
  } else if (isAuthorFeed) {
    // STRICT author isolation: ONLY try this exact author's RSS feed (NEVER fall back to the publication's root /feed/!)
    const cleanPath = siteUrl.pathname.replace(/\/+$/, "");
    if (/\/(feed|rss)(\/|\.xml)?$/i.test(cleanPath)) {
      candidates.push(siteUrl.toString());
    } else {
      candidates.push(`${siteUrl.origin}${cleanPath}/feed/`);
      candidates.push(`${siteUrl.origin}${cleanPath}/feed`);
      candidates.push(`${siteUrl.origin}${cleanPath}/rss`);
      candidates.push(siteUrl.toString());
    }
  } else if (customSubpath) {
    const cleanPath = siteUrl.pathname.replace(/\/+$/, "");
    if (/\/(feed|rss)(\/|\.xml)?$/i.test(cleanPath) || siteUrl.searchParams.has("format")) {
      candidates.push(siteUrl.toString());
    } else {
      candidates.push(`${siteUrl.origin}${cleanPath}/feed/`);
      // e.g. /quick-cuts-page -> also try /quick-cuts/feed/
      if (/(?:-|_)pages?$/i.test(cleanPath)) {
        const stripped = cleanPath.replace(/(?:-|_)pages?$/i, "");
        if (stripped && stripped !== "/") {
          candidates.push(`${siteUrl.origin}${stripped}/feed/`);
        }
      }
      candidates.push(`${siteUrl.origin}${cleanPath}?format=rss`);
    }
  } else {
    const cleanPath = siteUrl.pathname.replace(/\/+$/, "");
    // Respect explicit WordPress /category/<slug> URLs when falling back from blocked WP REST API!
    if (cleanPath && cleanPath !== "/" && !/\/(feed|rss)(\/|\.xml)?$/i.test(cleanPath)) {
      candidates.push(`${siteUrl.origin}${cleanPath}/feed/`);
    }
    candidates.push(siteUrl.toString());
    if (!/\/(feed|rss)(\/|\.xml)?$/i.test(siteUrl.pathname) && !siteUrl.searchParams.has("format")) {
      candidates.push(`${siteUrl.origin}/category/reviews/feed/`);
      candidates.push(`${siteUrl.origin}/feed/`);
      candidates.push(`${siteUrl.origin}/rss.xml`);
      // Squarespace standard RSS endpoints
      candidates.push(`${siteUrl.origin}/blog?format=rss`);
      candidates.push(`${siteUrl.origin}/reviews?format=rss`);
      candidates.push(`${siteUrl.origin}/?format=rss`);
    }
  }

  const tried = new Set<string>();
  const fetchSingleRssPage = async (url: string): Promise<{ xml: string; posts: RawFetchedPost[] } | null> => {
    try {
      const res = await fetch(url, {
        headers: {
          Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml",
          "User-Agent": USER_AGENT,
        },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) return null;
      const xml = await res.text();
      if (!xml.includes("<item") && !xml.includes("<entry")) return null;
      const posts = parseRssXmlBlocks(xml, lbUser);
      if (posts.length === 0) return null;
      return { xml, posts };
    } catch {
      return null;
    }
  };

  const tryFeedUrl = async (url: string) => {
    if (tried.has(url)) return null;
    tried.add(url);

    // Letterboxd RSS is a single non-paginated feed (~50 recent reviews)
    if (lbUser && offset > 0) return null;

    const page1 = await fetchSingleRssPage(url);
    if (!page1 || page1.posts.length === 0) return null;

    const channelTitle = decodeHtmlEntities(extractXmlTag(page1.xml, "title") || "").trim();
    const itemsPerPage = page1.posts.length;
    // Detect upfront if RSS omits scores (needs per-article HTML hydration):
    // cap hydrated RSS batches at 30 items (3 pages) so scans ALWAYS finish in ~10-18s (well under Nginx's 60s timeout)
    // while feeds with embedded scores can pull up to 100 items cleanly.
    const needsHtmlHydration =
      !lbUser &&
      page1.posts
        .slice(0, 5)
        .filter((p) => extractRatingFromPost(p.titleHtml, p.contentHtml, p.categories) === null)
        .length >= Math.min(3, page1.posts.length);

    const effectiveLimit = needsHtmlHydration
      ? Math.min(30, maxPosts)
      : Math.min(100, maxPosts);
    let collected: RawFetchedPost[] = [];

    const buildPagedUrl = (pageNum: number) => {
      if (pageNum <= 1) return url;
      const u = new URL(url);
      u.searchParams.set("paged", String(pageNum));
      return u.toString();
    };

    const startPage = !lbUser && itemsPerPage > 0 ? Math.floor(offset / itemsPerPage) + 1 : 1;
    const maxPagesCap = needsHtmlHydration ? 3 : 10;
    const pagesNeeded = !lbUser && itemsPerPage > 0
      ? Math.min(maxPagesCap, Math.ceil(effectiveLimit / itemsPerPage))
      : 1;

    if (startPage === 1 && pagesNeeded === 1) {
      collected = page1.posts.slice(0, effectiveLimit);
    } else if (!lbUser) {
      const seenLinks = new Set<string>();
      const page1Links = new Set(page1.posts.map((p) => p.link));

      if (startPage === 1) {
        for (const p of page1.posts) {
          seenLinks.add(p.link);
          collected.push(p);
        }
      }

      const targetPages: number[] = [];
      for (let p = startPage === 1 ? 2 : startPage; p < startPage + pagesNeeded; p++) {
        targetPages.push(p);
      }

      // Fetch first target page to confirm server actually supports ?paged=N (not repeating page 1)
      if (targetPages.length > 0) {
        const probePageNum = targetPages[0];
        const probe = await fetchSingleRssPage(buildPagedUrl(probePageNum));
        const probeHasNew =
          probe && probe.posts.some((p) => !page1Links.has(p.link));

        if (probe && probeHasNew) {
          for (const p of probe.posts) {
            if (!seenLinks.has(p.link)) {
              seenLinks.add(p.link);
              collected.push(p);
            }
          }

          // Fetch remaining pages in parallel batches of 5
          const restPages = targetPages.slice(1);
          for (let i = 0; i < restPages.length && collected.length < effectiveLimit; i += 5) {
            const batchNums = restPages.slice(i, i + 5);
            const batchResults = await Promise.all(
              batchNums.map((num) => fetchSingleRssPage(buildPagedUrl(num)))
            );
            let addedInBatch = 0;
            for (const res of batchResults) {
              if (!res) continue;
              for (const p of res.posts) {
                if (!seenLinks.has(p.link)) {
                  seenLinks.add(p.link);
                  collected.push(p);
                  addedInBatch++;
                }
              }
            }
            if (addedInBatch === 0) break;
          }
        } else if (startPage > 1) {
          // Server doesn't paginate beyond page 1
          return null;
        }
      }
      collected = collected.slice(0, effectiveLimit);
    } else {
      collected = page1.posts.slice(0, effectiveLimit);
    }

    if (collected.length === 0) return null;

    // If RSS feed omits ratings (e.g. WordPress custom post type summary RSS like Quick Cuts),
    // hydrate full article HTML for same-host posts so scores & year metadata extract automatically!
    if (needsHtmlHydration) {
      await hydrateMissingRatingsFromArticlePages(
        collected,
        normalizeHost(siteUrl.hostname)
      );
    }

    const label = lbUser
      ? `Letterboxd (@${lbUser})`
      : channelTitle
        ? channelTitle.split(/\s*[–—|]\s*/)[0].trim() || "RSS Feed"
        : "RSS Feed";

    return {
      feedSource: lbUser
        ? `Letterboxd RSS (letterboxd.com/${lbUser})`
        : `RSS Feed (${url})`,
      categoriesUsed: [label],
      totalAvailable: null,
      posts: collected,
    };
  };

  for (const url of candidates) {
    const found = await tryFeedUrl(url);
    if (found && found.posts.length > 0) return found;
  }

  // Fallback HTML auto-discovery (discovers WordPress custom post type feeds like /quick-cuts/feed/
  // from listing pages like /quick-cuts-page/, plus standard <link rel="alternate"> feeds)
  if (!lbUser && !isAuthorFeed) {
    const discovered = await discoverHtmlRssLinks(siteUrl);
    for (const url of discovered) {
      const found = await tryFeedUrl(url);
      if (found && found.posts.length > 0) return found;
    }
  }

  return null;
}

export async function scanCriticWebsiteFeed(params: {
  userId: string;
  url: string;
  maxPosts?: number;
  offset?: number;
}): Promise<CriticFeedScanResult> {
  const safeUrl = validateSafeExternalUrl(params.url);
  const limit = Math.min(300, Math.max(10, Math.floor(params.maxPosts ?? 100)));
  const offset = Math.min(3000, Math.max(0, Math.floor(params.offset ?? 0)));

  // Route cleanly:
  // 1. Personal Letterboxd profile -> Letterboxd RSS directly
  // 2. Custom subpage / custom post type URL (e.g. /quick-cuts-page/ or /quick-cuts/feed/) -> try subpath RSS FIRST so WP /posts doesn't hijack it!
  // 3. Site root, /category/..., or /author/... -> try WordPress REST API first, then RSS fallback
  const isLetterboxdProfile = extractLetterboxdUsername(safeUrl) !== null;
  const preferRssFirst = isLetterboxdProfile || isCustomSubpath(safeUrl);

  const fetched = preferRssFirst
    ? (await tryFetchRssFeedPosts(safeUrl, limit, offset)) ??
      (!isLetterboxdProfile
        ? await tryFetchWordPressPosts(safeUrl, limit, offset)
        : null)
    : (await tryFetchWordPressPosts(safeUrl, limit, offset)) ??
      (await tryFetchRssFeedPosts(safeUrl, limit, offset));

  if (!fetched || fetched.posts.length === 0) {
    const isAuthor = AUTHOR_PATH_REGEX.test(safeUrl.pathname);
    throw new Error(
      isAuthor
        ? "This outlet does not expose a public author RSS/WordPress feed at that URL. You can still post your reviews directly on any movie or TV series page and attach your article link!"
        : "Could not find a public WordPress API or RSS review feed at that URL. Try pasting your site's Reviews category URL (e.g. https://yoursite.com/category/reviews/) or direct RSS feed URL."
    );
  }

  // Load lightweight DB catalog index + critic's existing reviews + other critics' claimed URLs + pending queue in parallel
  const [catalogRows, existingReviews, claimedByOthers, existingPending] = await Promise.all([
    prisma.title.findMany({
      select: {
        id: true,
        slug: true,
        title: true,
        type: true,
        releaseYear: true,
        directorOrCreator: true,
        posterUrl: true,
        isUpcoming: true,
        seasons: true,
      },
    }),
    prisma.roomReview.findMany({
      where: { userId: params.userId },
      select: { titleId: true, seasonNumber: true, score: true },
    }),
    prisma.roomReview.findMany({
      where: {
        userId: { not: params.userId },
        externalReviewUrl: { not: null },
      },
      select: { externalReviewUrl: true },
    }),
    prisma.pendingCriticImport.findMany({
      where: { userId: params.userId, status: "PENDING" },
      select: { sourceUrl: true },
    }),
  ]);

  const claimedUrlSet = new Set(
    claimedByOthers
      .map((r) => (r.externalReviewUrl ? normalizeCanonicalArticleUrl(r.externalReviewUrl) : ""))
      .filter(Boolean)
  );

  const existingReviewMap = new Map<string, number>();
  for (const r of existingReviews) {
    existingReviewMap.set(`${r.titleId}:${r.seasonNumber}`, r.score);
  }
  const existingPendingUrls = new Set(existingPending.map((p) => p.sourceUrl));

  // Build normalized lookup maps for instant O(1) exact title matching
  type CatalogIndexItem = (typeof catalogRows)[number] & {
    norm: string;
    normNoArticle: string;
    seasonCount: number;
  };

  const exactMap = new Map<string, CatalogIndexItem[]>();
  const noArticleMap = new Map<string, CatalogIndexItem[]>();

  for (const row of catalogRows) {
    const norm = normalizeForMatching(row.title);
    const normNoArticle = stripLeadingArticle(norm);
    const seasons = row.type === "TV_SERIES" ? parseStoredSeasons(row.seasons) : [];
    const item: CatalogIndexItem = {
      ...row,
      norm,
      normNoArticle,
      seasonCount: seasons.length,
    };

    const list1 = exactMap.get(norm) ?? [];
    list1.push(item);
    exactMap.set(norm, list1);

    const list2 = noArticleMap.get(normNoArticle) ?? [];
    list2.push(item);
    noArticleMap.set(normNoArticle, list2);
  }

  function directorsConflict(
    hint: string | null,
    dbDirector: string | null
  ): boolean {
    if (!hint || !dbDirector) return false;
    const hTokens = normalizeForMatching(hint)
      .split(" ")
      .filter((t) => t.length >= 4);
    const dTokens = new Set(
      normalizeForMatching(dbDirector)
        .split(" ")
        .filter((t) => t.length >= 4)
    );
    if (hTokens.length === 0 || dTokens.size === 0) return false;
    return !hTokens.some((t) => dTokens.has(t));
  }

  function pickBestCandidate(
    candidates: CatalogIndexItem[],
    post: ScannedRawPost,
    directorHint: string | null
  ): CatalogIndexItem | null {
    const filtered = candidates.filter((c) => {
      if (post.inferredType && c.type !== post.inferredType && post.seasonNumber > 0) {
        return false;
      }
      if (directorsConflict(directorHint, c.directorOrCreator)) {
        return false;
      }
      return true;
    });
    if (filtered.length === 0) return null;
    if (filtered.length === 1) return filtered[0];

    const postYear =
      post.releaseYearHint ??
      (post.publishedAt ? new Date(post.publishedAt).getUTCFullYear() : null);

    return [...filtered].sort((a, b) => {
      let scoreA = 0;
      let scoreB = 0;
      if (post.inferredType) {
        if (a.type === post.inferredType) scoreA += 20;
        if (b.type === post.inferredType) scoreB += 20;
      }
      if (postYear) {
        scoreA -= Math.min(15, Math.abs(a.releaseYear - postYear));
        scoreB -= Math.min(15, Math.abs(b.releaseYear - postYear));
      }
      return scoreB - scoreA;
    })[0];
  }

  // Sorted unique normalized catalog keys (longest first) for creative editorial headline prefix matching
  // e.g. "Avengers: Doomsday Brings Gloom with the Doom" -> matches "Avengers: Doomsday"
  const prefixEntries = Array.from(exactMap.entries())
    .filter(([k]) => k.length >= 6)
    .sort((a, b) => b[0].length - a[0].length);

  const matchedByKey = new Map<string, MatchedImportCandidate>();
  const unmatchedList: UnmatchedImportCandidate[] = [];
  let skippedNonScreenCount = 0;

  for (const raw of fetched.posts) {
    if (!raw.link || !raw.titleHtml) continue;
    // Layer 2 protection: never allow importing an article URL already claimed by another critic account
    if (claimedUrlSet.has(normalizeCanonicalArticleUrl(raw.link))) {
      continue;
    }
    const meta = extractTitleMetadata(raw.titleHtml, raw.contentHtml, raw.hintType);

    if (isLikelyNonScreenReview(meta.rawTitle, raw.link)) {
      skippedNonScreenCount += 1;
      continue;
    }

    const rawCategories =
      "categories" in raw && Array.isArray(raw.categories)
        ? (raw.categories as string[])
        : undefined;
    const structuredRating =
      "structuredRating" in raw && raw.structuredRating
        ? (raw.structuredRating as { originalRating: string; convertedScore: number })
        : null;
    const rating =
      structuredRating ??
      extractRatingFromPost(meta.rawTitle, raw.contentHtml, rawCategories);

    // On multi-category editorial feeds (e.g. Lists, Sponsored Content, Awards), skip non-review posts that carry no rating and no "review" headline
    if (
      !rating &&
      rawCategories &&
      rawCategories.some((c) =>
        /^(lists?|ranked lists?|sponsored content|awards\s*&\s*events|interviews?|news|trailers?|focus on)$/i.test(
          c.trim()
        )
      ) &&
      !/\breview\b/i.test(meta.rawTitle)
    ) {
      skippedNonScreenCount += 1;
      continue;
    }
    const excerpt = buildShortExcerpt(raw.excerptHtml, raw.contentHtml, 270);
    const publishedIso = raw.date
      ? (() => {
          const d = new Date(raw.date);
          return Number.isNaN(d.getTime()) ? null : d.toISOString();
        })()
      : null;

    const scannedPost: ScannedRawPost = {
      sourceUrl: raw.link,
      rawTitle: meta.rawTitle,
      extractedTitle: meta.extractedTitle,
      inferredType: meta.inferredType,
      seasonNumber: meta.seasonNumber,
      isSpoilerVariant: meta.isSpoilerVariant,
      releaseYearHint: meta.releaseYearHint,
      publishedAt: publishedIso,
      originalRating: rating?.originalRating ?? null,
      convertedScore: rating?.convertedScore ?? null,
      excerpt,
    };

    const norm = normalizeForMatching(meta.extractedTitle);
    const normNoArticle = stripLeadingArticle(norm);

    let matchedRow: CatalogIndexItem | null = null;
    let matchConfidence: "EXACT" | "HIGH" = "EXACT";

    if (exactMap.has(norm)) {
      matchedRow = pickBestCandidate(exactMap.get(norm)!, scannedPost, meta.directorHint);
      matchConfidence = "EXACT";
    } else if (normNoArticle.length >= 3 && noArticleMap.has(normNoArticle)) {
      matchedRow = pickBestCandidate(noArticleMap.get(normNoArticle)!, scannedPost, meta.directorHint);
      matchConfidence = "HIGH";
    } else if (norm.split(" ").length >= 3) {
      // Creative editorial headline prefix match (e.g. Film Obsessive / Variety / IndieWire style):
      // Headline starts cleanly with a catalog title followed by a space ("Mr. Irrelevant Blends...").
      const postYear =
        scannedPost.releaseYearHint ??
        (scannedPost.publishedAt ? new Date(scannedPost.publishedAt).getUTCFullYear() : null);

      for (const [catalogKey, group] of prefixEntries) {
        if (!norm.startsWith(`${catalogKey} `)) continue;
        const isSingleWord = !catalogKey.includes(" ");
        const eligibleGroup = isSingleWord
          ? postYear !== null
            ? group.filter((c) => Math.abs(c.releaseYear - postYear) <= 2)
            : []
          : group;
        if (eligibleGroup.length === 0) continue;

        const picked = pickBestCandidate(eligibleGroup, scannedPost, meta.directorHint);
        if (picked) {
          matchedRow = picked;
          matchConfidence = "HIGH";
          break;
        }
      }
    }

    if (matchedRow) {
      // Only attach a specific seasonNumber if the series actually has multiple seasons!
      const effectiveSeasonNumber =
        matchedRow.type === "TV_SERIES" &&
        matchedRow.seasonCount > 1 &&
        scannedPost.seasonNumber > 0 &&
        scannedPost.seasonNumber <= matchedRow.seasonCount
          ? scannedPost.seasonNumber
          : 0;

      const dedupeKey = `${matchedRow.id}:${effectiveSeasonNumber}`;
      const existingScore =
        existingReviewMap.get(dedupeKey) ?? null;

      const candidate: MatchedImportCandidate = {
        ...scannedPost,
        titleId: matchedRow.id,
        titleSlug: matchedRow.slug,
        matchedTitle: matchedRow.title,
        matchedType: matchedRow.type as MediaType,
        matchedReleaseYear: matchedRow.releaseYear,
        matchedPosterUrl: matchedRow.posterUrl,
        matchedIsUpcoming: matchedRow.isUpcoming,
        effectiveSeasonNumber,
        matchConfidence,
        alreadyImported: existingScore !== null,
        existingScore,
      };

      const prev = matchedByKey.get(dedupeKey);
      if (!prev) {
        matchedByKey.set(dedupeKey, candidate);
      } else {
        // Prefer non-spoiler review over spoiler review, and rated over unrated
        const prevPriority =
          (prev.isSpoilerVariant ? 0 : 2) + (prev.convertedScore !== null ? 1 : 0);
        const nextPriority =
          (candidate.isSpoilerVariant ? 0 : 2) + (candidate.convertedScore !== null ? 1 : 0);
        if (nextPriority > prevPriority) {
          matchedByKey.set(dedupeKey, candidate);
        }
      }
    } else {
      unmatchedList.push({
        ...scannedPost,
        alreadyQueued: existingPendingUrls.has(scannedPost.sourceUrl),
      });
    }
  }

  return {
    normalizedSiteUrl: safeUrl.toString(),
    feedSource: fetched.feedSource,
    categoriesUsed: fetched.categoriesUsed,
    scannedPostsCount: fetched.posts.length,
    totalAvailableOnSite: fetched.totalAvailable,
    rangeStart: offset + 1,
    rangeEnd: offset + fetched.posts.length,
    matched: Array.from(matchedByKey.values()),
    unmatched: unmatchedList,
    skippedNonScreenCount,
  };
}

/**
 * Automatically attaches any waiting PendingCriticImport reviews when a matching
 * Movie or TV Series is added to the catalog (via Admin Studio, TMDB import, or daily sync).
 * Recalculates the title's Approved Critics score immediately without touching Founder's Cut!
 */
export async function attachPendingCriticImportsForTitle(title: {
  id: string;
  title: string;
  type: MediaType | string;
  releaseYear: number;
  imdbId?: string | null;
  tmdbId?: number | null;
  seasons?: unknown;
}): Promise<number> {
  const pendingRows = await prisma.pendingCriticImport.findMany({
    where: { status: "PENDING" },
    include: {
      user: { select: { id: true, isCritic: true } },
    },
  });
  if (pendingRows.length === 0) return 0;

  const targetImdb = title.imdbId?.trim().toLowerCase() ?? null;
  const targetTmdb = typeof title.tmdbId === "number" ? title.tmdbId : null;
  const targetNorm = normalizeForMatching(title.title);
  const targetNoArt = stripLeadingArticle(targetNorm);
  const parsedSeasons =
    title.type === "TV_SERIES" ? parseStoredSeasons(title.seasons) : [];

  const matching = pendingRows.filter((row) => {
    if (!row.user.isCritic) return false;
    if (row.mediaType && row.mediaType !== title.type) return false;

    // Strict ID-only matching for API-queued items (or any item carrying imdbId/tmdbId)
    if (row.origin === "API" || row.imdbId || row.tmdbId) {
      if (row.imdbId && targetImdb && row.imdbId.trim().toLowerCase() === targetImdb) {
        return true;
      }
      if (
        row.tmdbId !== null &&
        targetTmdb !== null &&
        row.tmdbId === targetTmdb &&
        (!row.mediaType || row.mediaType === title.type)
      ) {
        return true;
      }
      // Never fuzzy-match API rows by title text
      return false;
    }

    if (
      row.releaseYear &&
      Math.abs(row.releaseYear - title.releaseYear) > 2
    ) {
      return false;
    }
    const rowNorm = normalizeForMatching(row.extractedTitle);
    const rowNoArt = stripLeadingArticle(rowNorm);
    return (
      rowNorm === targetNorm ||
      (targetNoArt.length >= 3 && rowNoArt === targetNoArt)
    );
  });

  if (matching.length === 0) return 0;

  let attachedCount = 0;
  for (const row of matching) {
    if (row.score === null || !isValidSteppedScore(row.score)) {
      continue;
    }

    const isHttpExternalUrl = /^https?:\/\//i.test(row.sourceUrl);

    // Verify no other critic already claimed this exact article URL (for real website URLs)
    if (isHttpExternalUrl) {
      const canonical = normalizeCanonicalArticleUrl(row.sourceUrl);
      const otherClaims = await prisma.roomReview.findMany({
        where: {
          userId: { not: row.userId },
          externalReviewUrl: { not: null },
        },
        select: { externalReviewUrl: true },
      });
      const claimedElsewhere = otherClaims.some(
        (c) =>
          c.externalReviewUrl &&
          normalizeCanonicalArticleUrl(c.externalReviewUrl) === canonical
      );
      if (claimedElsewhere) continue;
    }

    const effectiveSeason =
      title.type === "TV_SERIES" &&
      parsedSeasons.length > 1 &&
      row.seasonNumber > 0 &&
      parsedSeasons.some((s) => s.seasonNumber === row.seasonNumber)
        ? row.seasonNumber
        : 0;

    const cleanComment = row.excerpt
      ? row.origin === "API"
        ? row.excerpt.slice(0, 1500)
        : isHttpExternalUrl
          ? row.excerpt.slice(0, 360)
          : row.excerpt.slice(0, 10000)
      : null;

    const upsertedReview = await prisma.roomReview.upsert({
      where: {
        titleId_userId_seasonNumber: {
          titleId: title.id,
          userId: row.userId,
          seasonNumber: effectiveSeason,
        },
      },
      update: {
        score: row.score,
        ...(cleanComment !== null ? { comment: cleanComment } : {}),
        ...(isHttpExternalUrl ? { externalReviewUrl: row.sourceUrl } : {}),
      },
      create: {
        titleId: title.id,
        userId: row.userId,
        seasonNumber: effectiveSeason,
        score: row.score,
        comment: cleanComment,
        externalReviewUrl: isHttpExternalUrl ? row.sourceUrl : null,
        ...(row.publishedAt ? { createdAt: row.publishedAt } : {}),
      },
      select: { id: true },
    });

    await prisma.pendingCriticImport.update({
      where: { id: row.id },
      data: { status: "ATTACHED" },
    });

    // If this queued row came from the Critic Publish API, promote its tracking status to PUBLISHED!
    await prisma.criticApiSubmission.updateMany({
      where: { pendingImportId: row.id },
      data: {
        status: "PUBLISHED",
        titleId: title.id,
        reviewId: upsertedReview.id,
        statusMessage: "Title added to catalog and verdict published live.",
      },
    });

    attachedCount += 1;
  }

  if (attachedCount > 0) {
    await recalculateTitleScores(title.id);
  }

  return attachedCount;
}
