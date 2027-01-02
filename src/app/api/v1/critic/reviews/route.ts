import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { recalculateTitleScores } from "@/lib/recalculateScores";
import { parseStoredSeasons } from "@/lib/seasons";
import {
  CRITIC_API_DAILY_WRITE_LIMIT,
  CRITIC_API_MAX_BODY_BYTES,
  CRITIC_API_MAX_OPEN_QUEUE_PER_CRITIC,
  authenticateCriticApiKey,
  buildPublicTitleUrl,
  buildStatusUrl,
  checkApiBurstRateLimit,
  checkDailyWriteLimit,
  checkOpenApiQueueLimit,
  findExactCatalogTitle,
  parseAndValidatePublishPayload,
  serializeSubmissionStatus,
  validateIdempotencyKey,
  validateReviewUrlForCritic,
} from "@/lib/criticApi";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    // 1. Authenticate Bearer API key (revoked or non-critic immediately rejected)
    const authResult = await authenticateCriticApiKey(request);
    if (!authResult.ok) {
      return NextResponse.json(
        { error: authResult.error, code: authResult.code },
        { status: authResult.status }
      );
    }
    const { apiKey, user } = authResult.auth;

    // 2. Reject oversized requests before reading into memory
    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader) {
      const len = Number(contentLengthHeader);
      if (Number.isFinite(len) && len > CRITIC_API_MAX_BODY_BYTES) {
        return NextResponse.json(
          {
            error: `Request payload exceeds ${CRITIC_API_MAX_BODY_BYTES} bytes.`,
            code: "PAYLOAD_TOO_LARGE",
          },
          { status: 413 }
        );
      }
    }

    // 3. Validate Idempotency-Key header (if supplied)
    const idempotencyCheck = validateIdempotencyKey(
      request.headers.get("idempotency-key")
    );
    if (!idempotencyCheck.ok) {
      return NextResponse.json(
        { error: idempotencyCheck.error, code: "INVALID_IDEMPOTENCY_KEY" },
        { status: 400 }
      );
    }
    const idempotencyKey = idempotencyCheck.key;

    // 4. Parse and strictly validate JSON payload
    const rawBodyText = await request.text();
    const parsed = parseAndValidatePublishPayload(rawBodyText);
    if (!parsed.ok) {
      return NextResponse.json(
        { error: parsed.error, code: parsed.code },
        { status: parsed.status }
      );
    }
    const payload = parsed.payload;

    // 5. Burst rate limit (30 req/min) + daily dryRun cap
    const burst = checkApiBurstRateLimit(apiKey.id, payload.dryRun);
    if (!burst.allowed) {
      return NextResponse.json(
        { error: burst.error, code: burst.code },
        {
          status: 429,
          headers: { "Retry-After": String(burst.retryAfterSeconds) },
        }
      );
    }

    // 6. Server-enforced DRY_RUN_ONLY sandbox protection
    if (apiKey.mode === "DRY_RUN_ONLY" && !payload.dryRun) {
      return NextResponse.json(
        {
          error:
            'This API key is currently in DRY_RUN_ONLY sandbox mode. Pass "dryRun": true while testing, or ask theCineMontage Admin to switch your key to LIVE mode.',
          code: "KEY_DRY_RUN_ONLY",
          keyMode: apiKey.mode,
        },
        { status: 403 }
      );
    }

    // 7. Strict domain-lock + canonical URL validation for reviewUrl (if supplied)
    const urlCheck = await validateReviewUrlForCritic(
      payload.reviewUrl,
      user.id,
      user.criticProfileLinks
    );
    if (!urlCheck.ok) {
      return NextResponse.json(
        { error: urlCheck.error, code: urlCheck.code },
        { status: 400 }
      );
    }
    const safeReviewUrl = urlCheck.normalizedUrl;

    // 8. Live Idempotency Replay check (before any DB writes!)
    if (!payload.dryRun && idempotencyKey) {
      const existingSubmission = await prisma.criticApiSubmission.findUnique({
        where: {
          userId_idempotencyKey: {
            userId: user.id,
            idempotencyKey,
          },
        },
        include: {
          title: {
            select: {
              id: true,
              slug: true,
              title: true,
              type: true,
              releaseYear: true,
            },
          },
        },
      });
      if (existingSubmission) {
        return NextResponse.json({
          ...serializeSubmissionStatus(existingSubmission),
          idempotentReplay: true,
        });
      }
    }

    // 9. Exact ID-only catalog lookup (zero fuzzy guessing; rejects conflicting IMDb/TMDB pairs)
    const hasExternalId = payload.imdbId !== null || payload.tmdbId !== null;
    const lookup = hasExternalId
      ? await findExactCatalogTitle(
          payload.imdbId,
          payload.tmdbId,
          payload.mediaType
        )
      : { ok: true as const, title: null };
    if (!lookup.ok) {
      return NextResponse.json(
        { error: lookup.error, code: lookup.code },
        { status: 400 }
      );
    }
    const matchedTitle = lookup.title;

    // Resolve seasonNumber cleanly for TV_SERIES
    let effectiveSeason = 0;
    if (matchedTitle && matchedTitle.type === "TV_SERIES" && payload.seasonNumber > 0) {
      const storedSeasons = parseStoredSeasons(matchedTitle.seasons);
      if (
        storedSeasons.length > 1 &&
        storedSeasons.some((s) => s.seasonNumber === payload.seasonNumber)
      ) {
        effectiveSeason = payload.seasonNumber;
      }
    }

    // Check existing review if title matched
    const existingReview = matchedTitle
      ? await prisma.roomReview.findUnique({
          where: {
            titleId_userId_seasonNumber: {
              titleId: matchedTitle.id,
              userId: user.id,
              seasonNumber: effectiveSeason,
            },
          },
          select: { id: true, score: true, createdAt: true },
        })
      : null;

    // 10. DRY RUN MODE: return exact simulated outcome with ZERO DB writes!
    // Always returns consistent `wouldUpdateExisting` and `effectiveSeasonNumber` fields.
    if (payload.dryRun) {
      if (!hasExternalId) {
        return NextResponse.json({
          dryRun: true,
          keyMode: apiKey.mode,
          wouldStatus: "needs_verification",
          wouldUpdateExisting: false,
          effectiveSeasonNumber: payload.seasonNumber,
          receivedScore: payload.receivedScore,
          mappedScore: payload.mappedScore,
          reviewUrl: safeReviewUrl,
          message:
            "Dry run valid. Because neither imdbId nor tmdbId was provided, a live call would be held safely as needs_verification without guessing.",
        });
      }

      if (!matchedTitle) {
        return NextResponse.json({
          dryRun: true,
          keyMode: apiKey.mode,
          wouldStatus: "queued",
          wouldUpdateExisting: false,
          effectiveSeasonNumber: payload.seasonNumber,
          receivedScore: payload.receivedScore,
          mappedScore: payload.mappedScore,
          reviewUrl: safeReviewUrl,
          message:
            "Dry run valid. ID is not yet in theCineMontage catalog; a live call would queue this review for catalog addition and return a trackingId.",
        });
      }

      if (existingReview && !payload.updateExisting) {
        return NextResponse.json({
          dryRun: true,
          keyMode: apiKey.mode,
          wouldStatus: "skipped",
          wouldUpdateExisting: false,
          effectiveSeasonNumber: effectiveSeason,
          reason: "review_already_exists",
          existingReviewId: existingReview.id,
          existingScore: existingReview.score,
          receivedScore: payload.receivedScore,
          mappedScore: payload.mappedScore,
          reviewUrl: safeReviewUrl,
          titleUrl: buildPublicTitleUrl(matchedTitle.slug),
          matchedTitle: {
            id: matchedTitle.id,
            slug: matchedTitle.slug,
            title: matchedTitle.title,
            mediaType: matchedTitle.type,
            releaseYear: matchedTitle.releaseYear,
            isUpcoming: matchedTitle.isUpcoming,
          },
          message:
            "Dry run valid. You already have a verdict for this title; a live call would skip it unless updateExisting is true.",
        });
      }

      return NextResponse.json({
        dryRun: true,
        keyMode: apiKey.mode,
        wouldStatus: "published",
        wouldUpdateExisting: Boolean(existingReview),
        receivedScore: payload.receivedScore,
        mappedScore: payload.mappedScore,
        effectiveSeasonNumber: effectiveSeason,
        reviewUrl: safeReviewUrl,
        titleUrl: buildPublicTitleUrl(matchedTitle.slug),
        matchedTitle: {
          id: matchedTitle.id,
          slug: matchedTitle.slug,
          title: matchedTitle.title,
          mediaType: matchedTitle.type,
          releaseYear: matchedTitle.releaseYear,
          isUpcoming: matchedTitle.isUpcoming,
        },
        message: existingReview
          ? "Dry run valid. A live call would update your existing Approved Critic verdict."
          : "Dry run valid. A live call would publish this Approved Critic verdict immediately.",
      });
    }

    // 11. LIVE WRITE MODE — enforce DB-backed daily write cap (200/day UTC)
    const dailyWrite = await checkDailyWriteLimit(apiKey.id);
    if (!dailyWrite.allowed) {
      return NextResponse.json(
        {
          error: `Daily live write limit reached (${CRITIC_API_DAILY_WRITE_LIMIT}/day UTC).`,
          code: "RATE_LIMIT_DAILY_WRITE",
        },
        { status: 429, headers: { "Retry-After": "3600" } }
      );
    }

    // Case A: Neither imdbId nor tmdbId -> Hold safely as NEEDS_VERIFICATION
    if (!hasExternalId) {
      const submission = await prisma.criticApiSubmission.create({
        data: {
          userId: user.id,
          apiKeyId: apiKey.id,
          idempotencyKey,
          imdbId: null,
          tmdbId: null,
          rawTitle: payload.title,
          mediaType: payload.mediaType,
          seasonNumber: payload.seasonNumber,
          releaseYear: payload.releaseYear,
          score: payload.mappedScore,
          reviewUrl: safeReviewUrl,
          excerpt: payload.excerpt,
          publishedAt: payload.publishedAt,
          status: "NEEDS_VERIFICATION",
          statusMessage:
            "Neither imdbId nor tmdbId was provided; held safely without title guessing.",
        },
      });

      return NextResponse.json(
        {
          status: "needs_verification",
          trackingId: submission.id,
          statusUrl: buildStatusUrl(submission.id),
          receivedScore: payload.receivedScore,
          mappedScore: payload.mappedScore,
          message:
            "Held safely for verification because neither imdbId nor tmdbId was provided.",
        },
        { status: 202 }
      );
    }

    // Case B: Exact title FOUND in catalog -> Publish / Update / Skip
    if (matchedTitle) {
      if (existingReview && !payload.updateExisting) {
        const submission = await prisma.criticApiSubmission.create({
          data: {
            userId: user.id,
            apiKeyId: apiKey.id,
            idempotencyKey,
            imdbId: payload.imdbId,
            tmdbId: payload.tmdbId,
            rawTitle: payload.title,
            mediaType: matchedTitle.type,
            seasonNumber: effectiveSeason,
            releaseYear: payload.releaseYear ?? matchedTitle.releaseYear,
            score: payload.mappedScore,
            reviewUrl: safeReviewUrl,
            excerpt: payload.excerpt,
            publishedAt: payload.publishedAt,
            status: "SKIPPED",
            statusMessage:
              "Approved Critic verdict already exists and updateExisting is false.",
            titleId: matchedTitle.id,
            reviewId: existingReview.id,
          },
        });

        return NextResponse.json({
          status: "skipped",
          reason: "review_already_exists",
          trackingId: submission.id,
          statusUrl: buildStatusUrl(submission.id),
          reviewId: existingReview.id,
          existingScore: existingReview.score,
          receivedScore: payload.receivedScore,
          mappedScore: payload.mappedScore,
          titleUrl: buildPublicTitleUrl(matchedTitle.slug),
        });
      }

      const upsertedReview = existingReview
        ? await prisma.roomReview.update({
            where: { id: existingReview.id },
            data: {
              score: payload.mappedScore,
              ...(payload.excerpt !== null ? { comment: payload.excerpt } : {}),
              ...(safeReviewUrl !== null ? { externalReviewUrl: safeReviewUrl } : {}),
            },
            select: { id: true, score: true },
          })
        : await prisma.roomReview.create({
            data: {
              titleId: matchedTitle.id,
              userId: user.id,
              seasonNumber: effectiveSeason,
              score: payload.mappedScore,
              comment: payload.excerpt,
              externalReviewUrl: safeReviewUrl,
              ...(payload.publishedAt ? { createdAt: payload.publishedAt } : {}),
            },
            select: { id: true, score: true },
          });

      await recalculateTitleScores(matchedTitle.id);

      const submission = await prisma.criticApiSubmission.create({
        data: {
          userId: user.id,
          apiKeyId: apiKey.id,
          idempotencyKey,
          imdbId: payload.imdbId,
          tmdbId: payload.tmdbId,
          rawTitle: payload.title,
          mediaType: matchedTitle.type,
          seasonNumber: effectiveSeason,
          releaseYear: payload.releaseYear ?? matchedTitle.releaseYear,
          score: payload.mappedScore,
          reviewUrl: safeReviewUrl,
          excerpt: payload.excerpt,
          publishedAt: payload.publishedAt,
          status: "PUBLISHED",
          statusMessage: existingReview
            ? "Existing Approved Critic verdict updated."
            : "Approved Critic verdict published live.",
          titleId: matchedTitle.id,
          reviewId: upsertedReview.id,
        },
      });

      return NextResponse.json(
        {
          status: "published",
          updated: Boolean(existingReview),
          trackingId: submission.id,
          statusUrl: buildStatusUrl(submission.id),
          reviewId: upsertedReview.id,
          receivedScore: payload.receivedScore,
          mappedScore: payload.mappedScore,
          effectiveSeasonNumber: effectiveSeason,
          titleUrl: buildPublicTitleUrl(matchedTitle.slug),
        },
        { status: existingReview ? 200 : 201 }
      );
    }

    // Case C: Valid imdbId / tmdbId NOT YET in our catalog -> Queue safely in PendingCriticImport
    const queueCap = await checkOpenApiQueueLimit(user.id);
    if (!queueCap.allowed) {
      return NextResponse.json(
        {
          error: `Open API queue limit reached (${CRITIC_API_MAX_OPEN_QUEUE_PER_CRITIC} pending titles). Wait for queued titles to be processed before queuing more.`,
          code: "QUEUE_LIMIT_REACHED",
        },
        { status: 429 }
      );
    }

    const syntheticKey =
      payload.imdbId ??
      `tmdb-${(payload.mediaType ?? "MOVIE").toLowerCase()}-${payload.tmdbId}`;
    const queueSourceUrl =
      safeReviewUrl ??
      `api://${syntheticKey}${payload.seasonNumber > 0 ? `/s${payload.seasonNumber}` : ""}`;

    const pendingRow = await prisma.pendingCriticImport.upsert({
      where: {
        userId_sourceUrl: {
          userId: user.id,
          sourceUrl: queueSourceUrl,
        },
      },
      update: {
        rawTitle: payload.title,
        extractedTitle: payload.title,
        mediaType: payload.mediaType,
        seasonNumber: payload.seasonNumber,
        releaseYear: payload.releaseYear,
        imdbId: payload.imdbId,
        tmdbId: payload.tmdbId,
        origin: "API",
        score: payload.mappedScore,
        excerpt: payload.excerpt,
        publishedAt: payload.publishedAt,
        status: "PENDING",
      },
      create: {
        userId: user.id,
        sourceUrl: queueSourceUrl,
        rawTitle: payload.title,
        extractedTitle: payload.title,
        mediaType: payload.mediaType,
        seasonNumber: payload.seasonNumber,
        releaseYear: payload.releaseYear,
        imdbId: payload.imdbId,
        tmdbId: payload.tmdbId,
        origin: "API",
        originalRating: `${payload.receivedScore}/5`,
        score: payload.mappedScore,
        excerpt: payload.excerpt,
        publishedAt: payload.publishedAt,
        status: "PENDING",
      },
      select: { id: true },
    });

    // If an older CriticApiSubmission was already linked to this exact pendingRow, reuse or link cleanly
    const existingLinked = await prisma.criticApiSubmission.findUnique({
      where: { pendingImportId: pendingRow.id },
      select: { id: true },
    });

    const submission = existingLinked
      ? await prisma.criticApiSubmission.update({
          where: { id: existingLinked.id },
          data: {
            ...(idempotencyKey ? { idempotencyKey } : {}),
            score: payload.mappedScore,
            excerpt: payload.excerpt,
            reviewUrl: safeReviewUrl,
            publishedAt: payload.publishedAt,
            status: "QUEUED",
            statusMessage:
              "Title not yet in catalog; queued with exact ID for auto-publish.",
          },
          select: { id: true },
        })
      : await prisma.criticApiSubmission.create({
          data: {
            userId: user.id,
            apiKeyId: apiKey.id,
            idempotencyKey,
            imdbId: payload.imdbId,
            tmdbId: payload.tmdbId,
            rawTitle: payload.title,
            mediaType: payload.mediaType,
            seasonNumber: payload.seasonNumber,
            releaseYear: payload.releaseYear,
            score: payload.mappedScore,
            reviewUrl: safeReviewUrl,
            excerpt: payload.excerpt,
            publishedAt: payload.publishedAt,
            status: "QUEUED",
            statusMessage:
              "Title not yet in catalog; queued with exact ID for auto-publish.",
            pendingImportId: pendingRow.id,
          },
          select: { id: true },
        });

    return NextResponse.json(
      {
        status: "queued",
        trackingId: submission.id,
        statusUrl: buildStatusUrl(submission.id),
        receivedScore: payload.receivedScore,
        mappedScore: payload.mappedScore,
        message:
          "Title is not yet in theCineMontage catalog. Queued with exact ID and will attach automatically once added.",
      },
      { status: 202 }
    );
  } catch (error) {
    console.error("POST /api/v1/critic/reviews error:", error);
    return NextResponse.json(
      { error: "Internal server error processing review submission.", code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}
