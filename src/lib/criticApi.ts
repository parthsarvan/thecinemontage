import crypto from "crypto";
import type { CriticApiKeyMode, CriticApiSubmissionStatus, MediaType } from "@prisma/client";
import { prisma } from "./prisma";
import { snapToSteppedScale } from "./scoring";
import {
  getApprovedCriticScopes,
  isUrlAllowedForScopes,
  normalizeCanonicalArticleUrl,
} from "./criticImporter";
import { extractPublicCriticUrls, isCompetitorAggregatorUrl } from "./critics";

export const CRITIC_API_MAX_BODY_BYTES = 16 * 1024; // 16 KB hard payload cap
export const CRITIC_API_BURST_LIMIT_PER_MINUTE = 30;
export const CRITIC_API_DAILY_WRITE_LIMIT = 200;
export const CRITIC_API_DAILY_READ_OR_DRYRUN_LIMIT = 500;
export const CRITIC_API_MAX_OPEN_QUEUE_PER_CRITIC = 300;
export const CRITIC_API_MAX_EXCERPT_LENGTH = 1500;
export const CRITIC_API_MAX_REVIEW_URL_LENGTH = 500;

const PUBLIC_BASE_URL = "https://thecinemontage.com";

// In-memory rolling burst & read/dryRun limiters (resets on restart; writes are ALSO DB-capped!)
const burstBuckets = new Map<string, number[]>();
const dailyReadBuckets = new Map<string, { day: string; count: number }>();
const lastUsedTouchCache = new Map<string, number>();

export interface AuthenticatedCriticKey {
  apiKey: {
    id: string;
    label: string;
    keyPrefix: string;
    mode: CriticApiKeyMode;
    userId: string;
  };
  user: {
    id: string;
    name: string;
    email: string;
    isCritic: boolean;
    criticPublication: string | null;
    criticProfileLinks: string | null;
  };
}

export interface ValidatedPublishPayload {
  imdbId: string | null;
  tmdbId: number | null;
  title: string;
  mediaType: MediaType | null;
  releaseYear: number | null;
  seasonNumber: number;
  receivedScore: number;
  mappedScore: number;
  excerpt: string | null;
  reviewUrl: string | null;
  publishedAt: Date | null;
  updateExisting: boolean;
  dryRun: boolean;
}

export function generateCriticApiKeyRaw(): {
  rawKey: string;
  keyPrefix: string;
  keyHash: string;
} {
  const secret = crypto.randomBytes(24).toString("base64url");
  const rawKey = `tcm_live_${secret}`;
  const keyPrefix = rawKey.slice(0, 14);
  const keyHash = hashCriticApiKey(rawKey);
  return { rawKey, keyPrefix, keyHash };
}

export function hashCriticApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey.trim()).digest("hex");
}

export function buildPublicTitleUrl(slug: string): string {
  return `${PUBLIC_BASE_URL}/title/${slug}`;
}

export function buildStatusUrl(trackingId: string): string {
  return `${PUBLIC_BASE_URL}/api/v1/critic/reviews/status/${trackingId}`;
}

function getUtcDayKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function getUtcDayStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/**
 * Authenticates an `Authorization: Bearer tcm_live_...` header.
 * Strictly requires an active (non-revoked) key belonging to an active Approved Critic (`isCritic === true`).
 */
export async function authenticateCriticApiKey(
  request: Request
): Promise<
  | { ok: true; auth: AuthenticatedCriticKey }
  | { ok: false; status: number; code: string; error: string }
> {
  const header = request.headers.get("authorization")?.trim() ?? "";
  if (!header.toLowerCase().startsWith("bearer ")) {
    return {
      ok: false,
      status: 401,
      code: "MISSING_AUTH",
      error: "Missing Authorization header. Expected: Authorization: Bearer <api_key>.",
    };
  }

  const rawKey = header.slice(7).trim();
  if (!rawKey || rawKey.length < 20 || rawKey.length > 128 || !rawKey.startsWith("tcm_live_")) {
    return {
      ok: false,
      status: 401,
      code: "INVALID_API_KEY",
      error: "Invalid API key format.",
    };
  }

  const keyHash = hashCriticApiKey(rawKey);
  const record = await prisma.criticApiKey.findUnique({
    where: { keyHash },
    select: {
      id: true,
      label: true,
      keyPrefix: true,
      mode: true,
      userId: true,
      revokedAt: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          isCritic: true,
          criticPublication: true,
          criticProfileLinks: true,
        },
      },
    },
  });

  if (!record || record.revokedAt !== null) {
    return {
      ok: false,
      status: 401,
      code: "REVOKED_OR_UNKNOWN_KEY",
      error: "API key is invalid or has been revoked.",
    };
  }

  if (!record.user.isCritic) {
    return {
      ok: false,
      status: 403,
      code: "CRITIC_STATUS_REQUIRED",
      error: "API access requires an active Approved Critic account.",
    };
  }

  // Debounce lastUsedAt writes to at most once every 60 seconds per key
  const nowMs = Date.now();
  const lastTouch = lastUsedTouchCache.get(record.id) ?? 0;
  if (nowMs - lastTouch >= 60_000) {
    lastUsedTouchCache.set(record.id, nowMs);
    prisma.criticApiKey
      .update({
        where: { id: record.id },
        data: { lastUsedAt: new Date(nowMs) },
      })
      .catch(() => {});
  }

  return {
    ok: true,
    auth: {
      apiKey: {
        id: record.id,
        label: record.label,
        keyPrefix: record.keyPrefix,
        mode: record.mode,
        userId: record.userId,
      },
      user: record.user,
    },
  };
}

/**
 * Enforces rolling 60-second burst limit + daily cap for read / dry-run requests.
 */
export function checkApiBurstRateLimit(
  apiKeyId: string,
  countTowardDailyReadCap: boolean
): { allowed: true } | { allowed: false; retryAfterSeconds: number; code: string; error: string } {
  const now = Date.now();
  const windowStart = now - 60_000;
  const timestamps = (burstBuckets.get(apiKeyId) ?? []).filter((ts) => ts > windowStart);

  if (timestamps.length >= CRITIC_API_BURST_LIMIT_PER_MINUTE) {
    const oldest = timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + 60_000 - now) / 1000));
    burstBuckets.set(apiKeyId, timestamps);
    return {
      allowed: false,
      retryAfterSeconds,
      code: "RATE_LIMIT_BURST",
      error: `Rate limit exceeded (max ${CRITIC_API_BURST_LIMIT_PER_MINUTE} requests/minute). Retry in ${retryAfterSeconds}s.`,
    };
  }

  timestamps.push(now);
  burstBuckets.set(apiKeyId, timestamps);

  if (countTowardDailyReadCap) {
    const today = getUtcDayKey();
    const bucket = dailyReadBuckets.get(apiKeyId);
    if (!bucket || bucket.day !== today) {
      dailyReadBuckets.set(apiKeyId, { day: today, count: 1 });
    } else if (bucket.count >= CRITIC_API_DAILY_READ_OR_DRYRUN_LIMIT) {
      return {
        allowed: false,
        retryAfterSeconds: 3600,
        code: "RATE_LIMIT_DAILY_READ",
        error: `Daily read/dry-run limit reached (${CRITIC_API_DAILY_READ_OR_DRYRUN_LIMIT}/day UTC).`,
      };
    } else {
      bucket.count += 1;
    }
  }

  return { allowed: true };
}

/**
 * DB-backed daily write cap (survives restarts so a runaway script can never flood PostgreSQL).
 */
export async function checkDailyWriteLimit(
  apiKeyId: string
): Promise<{ allowed: true; usedToday: number } | { allowed: false; usedToday: number }> {
  const usedToday = await prisma.criticApiSubmission.count({
    where: {
      apiKeyId,
      createdAt: { gte: getUtcDayStart() },
    },
  });
  if (usedToday >= CRITIC_API_DAILY_WRITE_LIMIT) {
    return { allowed: false, usedToday };
  }
  return { allowed: true, usedToday };
}

export async function checkOpenApiQueueLimit(
  userId: string
): Promise<{ allowed: true; openCount: number } | { allowed: false; openCount: number }> {
  const openCount = await prisma.pendingCriticImport.count({
    where: {
      userId,
      origin: "API",
      status: "PENDING",
    },
  });
  if (openCount >= CRITIC_API_MAX_OPEN_QUEUE_PER_CRITIC) {
    return { allowed: false, openCount };
  }
  return { allowed: true, openCount };
}

/**
 * Strips HTML tags and non-printable control characters for safe plain-text storage.
 */
function sanitizePlainText(value: string): string {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function validateIdempotencyKey(
  rawHeader: string | null
): { ok: true; key: string | null } | { ok: false; error: string } {
  if (!rawHeader || !rawHeader.trim()) {
    return { ok: true, key: null };
  }
  const key = rawHeader.trim();
  if (key.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(key)) {
    return {
      ok: false,
      error:
        "Invalid Idempotency-Key header. Use 1-128 characters matching [A-Za-z0-9._:-].",
    };
  }
  return { ok: true, key };
}

function isPrivateOrLocalHost(hostname: string): boolean {
  const h = hostname.toLowerCase().trim();
  if (
    h === "localhost" ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    h === "::1" ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(h)
  ) {
    return true;
  }
  return false;
}

/**
 * Validates that an optional `reviewUrl` is:
 * 1. Valid HTTPS URL (<= 500 chars), non-private, non-competitor aggregator
 * 2. Matches one of this critic's approved publication domains / profile links
 * 3. Not already claimed by a different critic account
 */
export async function validateReviewUrlForCritic(
  rawUrl: string | null,
  userId: string,
  criticProfileLinks: string | null
): Promise<
  | { ok: true; normalizedUrl: string | null }
  | { ok: false; code: string; error: string }
> {
  if (!rawUrl) {
    return { ok: true, normalizedUrl: null };
  }

  const trimmed = rawUrl.trim();
  if (trimmed.length > CRITIC_API_MAX_REVIEW_URL_LENGTH) {
    return {
      ok: false,
      code: "REVIEW_URL_TOO_LONG",
      error: `reviewUrl exceeds maximum length (${CRITIC_API_MAX_REVIEW_URL_LENGTH} chars).`,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      code: "INVALID_REVIEW_URL",
      error: "reviewUrl must be a valid https:// URL.",
    };
  }

  if (parsed.protocol !== "https:") {
    return {
      ok: false,
      code: "HTTPS_REQUIRED",
      error: "reviewUrl must use https://.",
    };
  }

  if (isPrivateOrLocalHost(parsed.hostname)) {
    return {
      ok: false,
      code: "INVALID_REVIEW_URL",
      error: "reviewUrl must point to a public domain.",
    };
  }

  if (isCompetitorAggregatorUrl(parsed.toString())) {
    return {
      ok: false,
      code: "DISALLOWED_REVIEW_DOMAIN",
      error:
        "reviewUrl cannot point to a third-party rating aggregator (IMDb, Rotten Tomatoes, Letterboxd, Metacritic, etc.). Link directly to your own publication.",
    };
  }

  const scopes = await getApprovedCriticScopes(userId);
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");

  // Also include approved public critic profile links (non-competitor) so links approved in Admin Studio work automatically
  const profileHosts = new Set<string>();
  for (const link of extractPublicCriticUrls(criticProfileLinks, 10)) {
    try {
      const h = new URL(link).hostname.toLowerCase().replace(/^www\./, "");
      if (h && !isCompetitorAggregatorUrl(link) && !isPrivateOrLocalHost(h)) {
        profileHosts.add(h);
      }
    } catch {
      // ignore invalid stored URL
    }
  }

  const allowedByScope = isUrlAllowedForScopes(parsed, scopes, true);
  const allowedByProfile = Array.from(profileHosts).some(
    (allowed) => host === allowed || host.endsWith(`.${allowed}`)
  );

  if (!allowedByScope && !allowedByProfile) {
    const allowedList = Array.from(
      new Set([...scopes.map((s) => s.label), ...Array.from(profileHosts)])
    );
    return {
      ok: false,
      code: "UNAPPROVED_REVIEW_DOMAIN",
      error:
        allowedList.length > 0
          ? `reviewUrl host "${host}" is not in your approved domains (${allowedList.join(", ")}).`
          : "No approved publication domains are configured on your critic profile yet. Contact theCineMontage Admin to verify your domain.",
    };
  }

  // Prevent cross-critic claim of the exact same canonical article URL
  const canonical = normalizeCanonicalArticleUrl(parsed.toString());
  const otherClaims = await prisma.roomReview.findMany({
    where: {
      userId: { not: userId },
      externalReviewUrl: { not: null },
    },
    select: { externalReviewUrl: true },
  });
  const claimedElsewhere = otherClaims.some(
    (c) =>
      c.externalReviewUrl &&
      normalizeCanonicalArticleUrl(c.externalReviewUrl) === canonical
  );
  if (claimedElsewhere) {
    return {
      ok: false,
      code: "URL_CLAIMED_BY_ANOTHER_CRITIC",
      error: "This reviewUrl is already linked to another Approved Critic's verdict.",
    };
  }

  return { ok: true, normalizedUrl: parsed.toString() };
}

/**
 * Strictly parses and validates the POST /api/v1/critic/reviews JSON body.
 */
export function parseAndValidatePublishPayload(
  rawBodyText: string
):
  | { ok: true; payload: ValidatedPublishPayload }
  | { ok: false; status: number; code: string; error: string } {
  if (Buffer.byteLength(rawBodyText, "utf8") > CRITIC_API_MAX_BODY_BYTES) {
    return {
      ok: false,
      status: 413,
      code: "PAYLOAD_TOO_LARGE",
      error: `Request payload exceeds ${CRITIC_API_MAX_BODY_BYTES} bytes.`,
    };
  }

  let body: Record<string, unknown>;
  try {
    const parsed = JSON.parse(rawBodyText);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_JSON",
        error: "Request body must be a JSON object.",
      };
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return {
      ok: false,
      status: 400,
      code: "INVALID_JSON",
      error: "Request body is not valid JSON.",
    };
  }

  // title (required)
  const rawTitle = typeof body.title === "string" ? sanitizePlainText(body.title) : "";
  if (!rawTitle || rawTitle.length > 240) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_TITLE",
      error: "title is required and must be 1-240 characters.",
    };
  }

  // imdbId (optional, strict tt + 7-10 digits)
  let imdbId: string | null = null;
  if (body.imdbId !== undefined && body.imdbId !== null && body.imdbId !== "") {
    if (typeof body.imdbId !== "string") {
      return {
        ok: false,
        status: 400,
        code: "INVALID_IMDB_ID",
        error: 'imdbId must be a string formatted like "tt1234567".',
      };
    }
    const cleaned = body.imdbId.trim().toLowerCase();
    if (!/^tt\d{7,10}$/.test(cleaned)) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_IMDB_ID",
        error: 'imdbId must match /^tt\\d{7,10}$/ (e.g. "tt15398776").',
      };
    }
    imdbId = cleaned;
  }

  // tmdbId (optional, positive integer)
  let tmdbId: number | null = null;
  if (body.tmdbId !== undefined && body.tmdbId !== null && body.tmdbId !== "") {
    const parsedNum =
      typeof body.tmdbId === "number"
        ? body.tmdbId
        : typeof body.tmdbId === "string" && /^\d+$/.test(body.tmdbId.trim())
          ? Number.parseInt(body.tmdbId.trim(), 10)
          : NaN;
    if (!Number.isInteger(parsedNum) || parsedNum < 1 || parsedNum > 999_999_999) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_TMDB_ID",
        error: "tmdbId must be a positive integer.",
      };
    }
    tmdbId = parsedNum;
  }

  // mediaType (optional unless tmdbId is provided without imdbId)
  let mediaType: MediaType | null = null;
  if (body.mediaType !== undefined && body.mediaType !== null && body.mediaType !== "") {
    if (typeof body.mediaType !== "string") {
      return {
        ok: false,
        status: 400,
        code: "INVALID_MEDIA_TYPE",
        error: 'mediaType must be "MOVIE" or "TV_SERIES".',
      };
    }
    const norm = body.mediaType.trim().toUpperCase().replace(/[\s-]+/g, "_");
    if (norm === "MOVIE" || norm === "FILM") {
      mediaType = "MOVIE";
    } else if (norm === "TV_SERIES" || norm === "TV" || norm === "SERIES" || norm === "SHOW") {
      mediaType = "TV_SERIES";
    } else {
      return {
        ok: false,
        status: 400,
        code: "INVALID_MEDIA_TYPE",
        error: 'mediaType must be "MOVIE" or "TV_SERIES".',
      };
    }
  }

  if (tmdbId !== null && !imdbId && !mediaType) {
    return {
      ok: false,
      status: 400,
      code: "MEDIA_TYPE_REQUIRED_FOR_TMDB",
      error:
        'mediaType ("MOVIE" or "TV_SERIES") is required when matching by tmdbId without imdbId, because TMDB movie and TV IDs overlap.',
    };
  }

  // releaseYear (optional)
  let releaseYear: number | null = null;
  if (body.releaseYear !== undefined && body.releaseYear !== null && body.releaseYear !== "") {
    const parsedYear =
      typeof body.releaseYear === "number"
        ? body.releaseYear
        : typeof body.releaseYear === "string" && /^\d{4}$/.test(body.releaseYear.trim())
          ? Number.parseInt(body.releaseYear.trim(), 10)
          : NaN;
    if (!Number.isInteger(parsedYear) || parsedYear < 1888 || parsedYear > 2035) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_RELEASE_YEAR",
        error: "releaseYear must be a 4-digit year between 1888 and 2035.",
      };
    }
    releaseYear = parsedYear;
  }

  // seasonNumber (optional, default 0)
  let seasonNumber = 0;
  if (body.seasonNumber !== undefined && body.seasonNumber !== null && body.seasonNumber !== "") {
    const parsedSeason =
      typeof body.seasonNumber === "number"
        ? body.seasonNumber
        : typeof body.seasonNumber === "string" && /^\d+$/.test(body.seasonNumber.trim())
          ? Number.parseInt(body.seasonNumber.trim(), 10)
          : NaN;
    if (!Number.isInteger(parsedSeason) || parsedSeason < 0 || parsedSeason > 99) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_SEASON_NUMBER",
        error: "seasonNumber must be an integer between 0 and 99.",
      };
    }
    seasonNumber = parsedSeason;
  }
  if (mediaType === "MOVIE" && seasonNumber !== 0) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_SEASON_FOR_MOVIE",
      error: "seasonNumber must be 0 (or omitted) for MOVIE titles.",
    };
  }

  // score (required, strictly JSON number 0..5 -> snapped to 21-step scale)
  if (
    typeof body.score !== "number" ||
    !Number.isFinite(body.score) ||
    body.score < 0 ||
    body.score > 5
  ) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_SCORE",
      error: "score is required and must be a JSON number between 0 and 5.",
    };
  }
  const rawScore = body.score;
  const mappedScore = snapToSteppedScale(rawScore);

  // excerpt (optional)
  let excerpt: string | null = null;
  if (body.excerpt !== undefined && body.excerpt !== null && body.excerpt !== "") {
    if (typeof body.excerpt !== "string") {
      return {
        ok: false,
        status: 400,
        code: "INVALID_EXCERPT",
        error: "excerpt must be a plain-text string.",
      };
    }
    const cleanExcerpt = sanitizePlainText(body.excerpt);
    if (cleanExcerpt.length > CRITIC_API_MAX_EXCERPT_LENGTH) {
      return {
        ok: false,
        status: 400,
        code: "EXCERPT_TOO_LONG",
        error: `excerpt exceeds maximum length of ${CRITIC_API_MAX_EXCERPT_LENGTH} characters.`,
      };
    }
    excerpt = cleanExcerpt || null;
  }

  // reviewUrl (optional string; domain-validated in async step)
  let reviewUrl: string | null = null;
  if (body.reviewUrl !== undefined && body.reviewUrl !== null && body.reviewUrl !== "") {
    if (typeof body.reviewUrl !== "string") {
      return {
        ok: false,
        status: 400,
        code: "INVALID_REVIEW_URL",
        error: "reviewUrl must be a string.",
      };
    }
    reviewUrl = body.reviewUrl.trim() || null;
  }

  // publishedAt (optional ISO date between 1990-01-01 and now + 24h)
  let publishedAt: Date | null = null;
  if (body.publishedAt !== undefined && body.publishedAt !== null && body.publishedAt !== "") {
    if (typeof body.publishedAt !== "string") {
      return {
        ok: false,
        status: 400,
        code: "INVALID_PUBLISHED_AT",
        error: 'publishedAt must be an ISO-8601 date string (e.g. "2027-01-12T15:00:00Z").',
      };
    }
    const parsedDate = new Date(body.publishedAt.trim());
    const minMs = Date.UTC(1990, 0, 1);
    const maxMs = Date.now() + 24 * 60 * 60 * 1000;
    if (Number.isNaN(parsedDate.getTime()) || parsedDate.getTime() < minMs || parsedDate.getTime() > maxMs) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_PUBLISHED_AT",
        error: "publishedAt must be a valid ISO-8601 date between 1990-01-01 and today.",
      };
    }
    publishedAt = parsedDate;
  }

  // booleans
  if (body.updateExisting !== undefined && typeof body.updateExisting !== "boolean") {
    return {
      ok: false,
      status: 400,
      code: "INVALID_UPDATE_EXISTING",
      error: "updateExisting must be a boolean.",
    };
  }
  if (body.dryRun !== undefined && typeof body.dryRun !== "boolean") {
    return {
      ok: false,
      status: 400,
      code: "INVALID_DRY_RUN",
      error: "dryRun must be a boolean.",
    };
  }

  return {
    ok: true,
    payload: {
      imdbId,
      tmdbId,
      title: rawTitle,
      mediaType,
      releaseYear,
      seasonNumber,
      receivedScore: rawScore,
      mappedScore,
      excerpt,
      reviewUrl,
      publishedAt,
      updateExisting: body.updateExisting === true,
      dryRun: body.dryRun === true,
    },
  };
}

const CATALOG_MATCH_SELECT = {
  id: true,
  slug: true,
  title: true,
  type: true,
  releaseYear: true,
  imdbId: true,
  tmdbId: true,
  isUpcoming: true,
  seasons: true,
} as const;

/**
 * Exact ID-only catalog lookup (never fuzzy title matching!).
 * Rejects contradictory imdbId + tmdbId / mediaType combinations with ID_CONFLICT
 * instead of silently picking one over the other.
 */
export async function findExactCatalogTitle(
  imdbId: string | null,
  tmdbId: number | null,
  mediaType: MediaType | null
) {
  const byImdb = imdbId
    ? await prisma.title.findFirst({
        where: { imdbId: { equals: imdbId, mode: "insensitive" } },
        select: CATALOG_MATCH_SELECT,
      })
    : null;

  const byTmdb =
    tmdbId !== null && mediaType
      ? await prisma.title.findUnique({
          where: { tmdbId_type: { tmdbId, type: mediaType } },
          select: CATALOG_MATCH_SELECT,
        })
      : null;

  if (byImdb) {
    if (mediaType && byImdb.type !== mediaType) {
      return {
        ok: false as const,
        code: "ID_CONFLICT",
        error: `imdbId "${imdbId}" matches "${byImdb.title}" (${byImdb.type}), which conflicts with mediaType "${mediaType}".`,
      };
    }
    if (byTmdb && byTmdb.id !== byImdb.id) {
      return {
        ok: false as const,
        code: "ID_CONFLICT",
        error: `imdbId "${imdbId}" ("${byImdb.title}") and tmdbId ${tmdbId} ("${byTmdb.title}") refer to different catalog titles.`,
      };
    }
    if (tmdbId !== null && byImdb.tmdbId !== null && byImdb.tmdbId !== tmdbId) {
      return {
        ok: false as const,
        code: "ID_CONFLICT",
        error: `imdbId "${imdbId}" ("${byImdb.title}") has stored tmdbId ${byImdb.tmdbId}, which conflicts with supplied tmdbId ${tmdbId}.`,
      };
    }
    return { ok: true as const, title: byImdb };
  }

  if (byTmdb) {
    if (
      imdbId &&
      byTmdb.imdbId &&
      byTmdb.imdbId.toLowerCase() !== imdbId.toLowerCase()
    ) {
      return {
        ok: false as const,
        code: "ID_CONFLICT",
        error: `tmdbId ${tmdbId} ("${byTmdb.title}") has stored imdbId "${byTmdb.imdbId}", which conflicts with supplied imdbId "${imdbId}".`,
      };
    }
    return { ok: true as const, title: byTmdb };
  }

  return { ok: true as const, title: null };
}

export function serializeSubmissionStatus(submission: {
  id: string;
  status: CriticApiSubmissionStatus;
  statusMessage: string | null;
  rawTitle: string;
  mediaType: MediaType | null;
  seasonNumber: number;
  releaseYear: number | null;
  imdbId: string | null;
  tmdbId: number | null;
  score: number;
  reviewId: string | null;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  title: {
    id: string;
    slug: string;
    title: string;
    type: MediaType;
    releaseYear: number;
  } | null;
}) {
  return {
    trackingId: submission.id,
    status: submission.status.toLowerCase(),
    statusMessage: submission.statusMessage,
    statusUrl: buildStatusUrl(submission.id),
    mappedScore: submission.score,
    reviewId: submission.reviewId,
    titleUrl: submission.title ? buildPublicTitleUrl(submission.title.slug) : null,
    matchedTitle: submission.title
      ? {
          id: submission.title.id,
          slug: submission.title.slug,
          title: submission.title.title,
          mediaType: submission.title.type,
          releaseYear: submission.title.releaseYear,
        }
      : null,
    submitted: {
      title: submission.rawTitle,
      mediaType: submission.mediaType,
      seasonNumber: submission.seasonNumber,
      releaseYear: submission.releaseYear,
      imdbId: submission.imdbId,
      tmdbId: submission.tmdbId,
      publishedAt: submission.publishedAt?.toISOString() ?? null,
    },
    createdAt: submission.createdAt.toISOString(),
    updatedAt: submission.updatedAt.toISOString(),
  };
}
