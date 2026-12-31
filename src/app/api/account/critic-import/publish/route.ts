import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { isValidSteppedScore, snapToSteppedScale } from "@/lib/scoring";
import { recalculateTitleScores } from "@/lib/recalculateScores";
import { parseStoredSeasons } from "@/lib/seasons";
import {
  getApprovedCriticScopes,
  isUrlAllowedForScopes,
  normalizeCanonicalArticleUrl,
  validateSafeExternalUrl,
} from "@/lib/criticImporter";

interface PublishItemInput {
  titleId: string;
  seasonNumber?: number;
  score: number;
  excerpt?: string | null;
  externalReviewUrl?: string | null;
  publishedAt?: string | null;
}

function parseSafeHistoricalDate(raw?: string | null): Date | null {
  if (!raw || typeof raw !== "string") return null;
  const d = new Date(raw.trim());
  if (Number.isNaN(d.getTime())) return null;
  const minMs = Date.UTC(1990, 0, 1);
  const maxMs = Date.now() + 24 * 60 * 60 * 1000;
  if (d.getTime() < minMs || d.getTime() > maxMs) return null;
  return d;
}

interface QueueUnmatchedInput {
  sourceUrl: string;
  rawTitle: string;
  extractedTitle: string;
  mediaType?: "MOVIE" | "TV_SERIES" | null;
  seasonNumber?: number;
  releaseYear?: number | null;
  originalRating?: string | null;
  score?: number | null;
  excerpt?: string | null;
  publishedAt?: string | null;
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: user.userId },
      select: { isCritic: true, role: true },
    });

    if (!dbUser?.isCritic) {
      return NextResponse.json(
        { error: "Only Approved Critics can publish imported critic reviews." },
        { status: 403 }
      );
    }

    // Layer 1 Security Lock: Verify critic's approved publication domains / author pages
    const allowedScopes =
      dbUser.role === "ADMIN" ? null : await getApprovedCriticScopes(user.userId);
    if (allowedScopes !== null && allowedScopes.length === 0) {
      return NextResponse.json(
        {
          error:
            "No verified publication website or author feed is linked to your Approved Critic profile yet.",
        },
        { status: 403 }
      );
    }

    const limit = checkRateLimit(`critic-publish:${user.userId}`, 15, 15 * 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many import actions. Please wait a few minutes." },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        }
      );
    }

    const body = await request.json().catch(() => ({}));
    const items: PublishItemInput[] = Array.isArray(body.items)
      ? body.items.slice(0, 300)
      : [];
    const queueUnmatched: QueueUnmatchedInput[] = Array.isArray(body.queueUnmatched)
      ? body.queueUnmatched.slice(0, 300)
      : [];

    if (items.length === 0 && queueUnmatched.length === 0) {
      return NextResponse.json(
        { error: "Select at least one review to import or queue." },
        { status: 400 }
      );
    }

    // Load all targeted titles once to verify they exist in DB and check season bounds
    const titleIds = Array.from(
      new Set(items.map((i) => String(i.titleId || "")).filter(Boolean))
    );
    const dbTitles =
      titleIds.length > 0
        ? await prisma.title.findMany({
            where: { id: { in: titleIds } },
            select: { id: true, type: true, seasons: true },
          })
        : [];
    const titleMap = new Map(dbTitles.map((t) => [t.id, t]));

    const [existingReviews, claimedByOthers] = await Promise.all([
      titleIds.length > 0
        ? prisma.roomReview.findMany({
            where: { userId: user.userId, titleId: { in: titleIds } },
            select: { titleId: true, seasonNumber: true },
          })
        : Promise.resolve([]),
      prisma.roomReview.findMany({
        where: {
          userId: { not: user.userId },
          externalReviewUrl: { not: null },
        },
        select: { externalReviewUrl: true },
      }),
    ]);
    const existingKeySet = new Set(
      existingReviews.map((r) => `${r.titleId}:${r.seasonNumber}`)
    );
    const claimedUrlSet = new Set(
      claimedByOthers
        .map((r) =>
          r.externalReviewUrl
            ? normalizeCanonicalArticleUrl(r.externalReviewUrl)
            : ""
        )
        .filter(Boolean)
    );

    let importedCount = 0;
    let updatedCount = 0;
    let skippedClaimedCount = 0;
    const touchedTitleIds = new Set<string>();

    for (const item of items) {
      const target = titleMap.get(String(item.titleId || ""));
      if (!target) continue;

      const numericScore = Number(item.score);
      if (Number.isNaN(numericScore) || !isValidSteppedScore(numericScore)) {
        continue;
      }

      let safeExternalUrl: string | null = null;
      if (item.externalReviewUrl && typeof item.externalReviewUrl === "string") {
        try {
          const parsedExt = validateSafeExternalUrl(item.externalReviewUrl);
          // Enforce Layer 1 (Domain / Author Scope Lock) on every single published link!
          if (allowedScopes !== null && !isUrlAllowedForScopes(parsedExt, allowedScopes, true)) {
            continue;
          }
          safeExternalUrl = parsedExt.toString();
        } catch {
          safeExternalUrl = null;
        }
      }
      if (allowedScopes !== null && !safeExternalUrl) {
        continue;
      }

      // Enforce Layer 2 (One Article URL = One Critic Only!)
      if (safeExternalUrl) {
        const canonical = normalizeCanonicalArticleUrl(safeExternalUrl);
        if (claimedUrlSet.has(canonical)) {
          skippedClaimedCount += 1;
          continue;
        }
      }

      let seasonNumber = 0;
      if (target.type === "TV_SERIES" && Number(item.seasonNumber) > 0) {
        const parsedSeasons = parseStoredSeasons(target.seasons);
        const requestedSeason = Math.floor(Number(item.seasonNumber));
        if (
          parsedSeasons.length > 1 &&
          parsedSeasons.some((s) => s.seasonNumber === requestedSeason)
        ) {
          seasonNumber = requestedSeason;
        }
      }

      // Keep imported excerpts strictly short (2–3 lines, max 360 chars) so readers click through to the critic's site!
      const rawExcerpt =
        typeof item.excerpt === "string" ? item.excerpt.trim() : "";
      const comment =
        rawExcerpt.length > 0 ? rawExcerpt.slice(0, 360) : null;

      const key = `${target.id}:${seasonNumber}`;
      const alreadyExisted = existingKeySet.has(key);
      const originalPublishedAt = parseSafeHistoricalDate(item.publishedAt);

      await prisma.roomReview.upsert({
        where: {
          titleId_userId_seasonNumber: {
            titleId: target.id,
            userId: user.userId,
            seasonNumber,
          },
        },
        update: {
          score: numericScore,
          comment,
          externalReviewUrl: safeExternalUrl,
          ...(originalPublishedAt ? { createdAt: originalPublishedAt } : {}),
        },
        create: {
          titleId: target.id,
          userId: user.userId,
          seasonNumber,
          score: numericScore,
          comment,
          externalReviewUrl: safeExternalUrl,
          ...(originalPublishedAt
            ? { createdAt: originalPublishedAt, updatedAt: originalPublishedAt }
            : {}),
        },
      });

      if (alreadyExisted) {
        updatedCount += 1;
      } else {
        importedCount += 1;
        existingKeySet.add(key);
      }
      touchedTitleIds.add(target.id);
    }

    // Recalculate Approved Critics aggregates on every touched title!
    for (const tid of touchedTitleIds) {
      await recalculateTitleScores(tid);
    }

    // Optionally save unmatched movie/TV reviews into PendingCriticImport queue for Admin Studio!
    let queuedCount = 0;
    for (const q of queueUnmatched) {
      let safeSourceUrl: string;
      try {
        const parsedQ = validateSafeExternalUrl(String(q.sourceUrl || ""));
        if (allowedScopes !== null && !isUrlAllowedForScopes(parsedQ, allowedScopes, true)) {
          continue;
        }
        safeSourceUrl = parsedQ.toString();
      } catch {
        continue;
      }
      const extractedTitle = String(q.extractedTitle || "").trim().slice(0, 140);
      const rawTitle = String(q.rawTitle || extractedTitle).trim().slice(0, 240);
      if (!extractedTitle) continue;

      const parsedScore =
        q.score !== null && q.score !== undefined && Number.isFinite(Number(q.score))
          ? snapToSteppedScale(Number(q.score))
          : null;
      const pubDate =
        q.publishedAt && !Number.isNaN(new Date(q.publishedAt).getTime())
          ? new Date(q.publishedAt)
          : null;

      await prisma.pendingCriticImport.upsert({
        where: {
          userId_sourceUrl: {
            userId: user.userId,
            sourceUrl: safeSourceUrl,
          },
        },
        update: {
          extractedTitle,
          rawTitle,
          mediaType:
            q.mediaType === "MOVIE" || q.mediaType === "TV_SERIES"
              ? q.mediaType
              : null,
          seasonNumber: Math.max(0, Math.floor(Number(q.seasonNumber) || 0)),
          releaseYear:
            q.releaseYear && Number.isFinite(Number(q.releaseYear))
              ? Math.floor(Number(q.releaseYear))
              : null,
          originalRating: q.originalRating
            ? String(q.originalRating).trim().slice(0, 40)
            : null,
          score: parsedScore,
          excerpt: q.excerpt ? String(q.excerpt).trim().slice(0, 360) : null,
          publishedAt: pubDate,
          status: "PENDING",
        },
        create: {
          userId: user.userId,
          sourceUrl: safeSourceUrl,
          rawTitle,
          extractedTitle,
          mediaType:
            q.mediaType === "MOVIE" || q.mediaType === "TV_SERIES"
              ? q.mediaType
              : null,
          seasonNumber: Math.max(0, Math.floor(Number(q.seasonNumber) || 0)),
          releaseYear:
            q.releaseYear && Number.isFinite(Number(q.releaseYear))
              ? Math.floor(Number(q.releaseYear))
              : null,
          originalRating: q.originalRating
            ? String(q.originalRating).trim().slice(0, 40)
            : null,
          score: parsedScore,
          excerpt: q.excerpt ? String(q.excerpt).trim().slice(0, 360) : null,
          publishedAt: pubDate,
          status: "PENDING",
        },
      });
      queuedCount += 1;
    }

    return NextResponse.json({
      ok: true,
      importedCount,
      updatedCount,
      queuedCount,
      skippedClaimedCount,
    });
  } catch (error) {
    console.error("POST /api/account/critic-import/publish error:", error);
    return NextResponse.json(
      { error: "Failed to publish imported critic reviews." },
      { status: 500 }
    );
  }
}
