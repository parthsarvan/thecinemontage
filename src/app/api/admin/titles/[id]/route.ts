import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { toAdminTitle } from "@/lib/serializers";
import {
  computeFoundersCutFromPlatforms,
  snapToSteppedScale,
} from "@/lib/scoring";
import { dispatchReviewLiveNotifications } from "@/lib/notifications";
import { parseYouTubeKey } from "@/lib/tmdb";
import { syncVerdictLineInReview } from "@/lib/aiReview";
import { calibrateSeasonsForSeries, parseStoredSeasons } from "@/lib/seasons";

function isSafeMediaUrl(url: string): boolean {
  if (url.startsWith("/uploads/") || url.startsWith("/posters/")) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function parseOptionalFloat(value: unknown, max: number): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (Number.isNaN(n)) return null;
  return Math.max(0, Math.min(max, n));
}

function parseOptionalBigInt(value: unknown): bigint | null {
  if (value === null || value === undefined || value === "") return null;
  const cleaned = String(value).replace(/[$,\s]/g, "");
  if (!cleaned) return null;
  const n = Number(cleaned);
  if (Number.isNaN(n) || n <= 0) return null;
  return BigInt(Math.round(n));
}

function parseOptionalDate(value: unknown): Date | null {
  if (!value || typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const d = new Date(`${trimmed}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function parseStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const { id } = await context.params;
    const existing = await prisma.title.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Title not found." }, { status: 404 });
    }

    const body = await request.json();

    if (body.posterUrl && !isSafeMediaUrl(String(body.posterUrl).trim())) {
      return NextResponse.json(
        { error: "Invalid poster URL." },
        { status: 400 }
      );
    }
    if (body.backdropUrl && !isSafeMediaUrl(String(body.backdropUrl).trim())) {
      return NextResponse.json(
        { error: "Invalid backdrop URL." },
        { status: 400 }
      );
    }

    const platformInputs = {
      imdbScore: parseOptionalFloat(body.imdbScore, 10),
      rottenTomatoesScore: parseOptionalFloat(body.rottenTomatoesScore, 100),
      metacriticScore: parseOptionalFloat(body.metacriticScore, 100),
      ignScore: parseOptionalFloat(body.ignScore, 10),
      indianExpressScore: parseOptionalFloat(body.indianExpressScore, 5),
      toiScore: parseOptionalFloat(body.toiScore, 5),
      letterboxdScore: parseOptionalFloat(body.letterboxdScore, 5),
      justWatchScore: parseOptionalFloat(body.justWatchScore, 100),
      traktScore: parseOptionalFloat(body.traktScore, 100),
      bollywoodHungamaScore: parseOptionalFloat(body.bollywoodHungamaScore, 5),
      moctaleScore: parseOptionalFloat(body.moctaleScore, 100),
    };

    const nextIsUpcoming =
      body.isUpcoming !== undefined
        ? Boolean(body.isUpcoming)
        : existing.isUpcoming;

    let foundersCutScore = existing.foundersCutScore;
    if (nextIsUpcoming) {
      foundersCutScore = 0;
    } else if (
      body.foundersCutScore !== null &&
      body.foundersCutScore !== undefined &&
      body.foundersCutScore !== ""
    ) {
      foundersCutScore = snapToSteppedScale(Number(body.foundersCutScore));
    } else {
      const generated = computeFoundersCutFromPlatforms(platformInputs);
      if (generated) {
        foundersCutScore = generated.snappedScore;
      }
    }

    const incomingReview =
      body.foundersCutReview !== undefined
        ? String(body.foundersCutReview).trim() || null
        : existing.foundersCutReview;

    const nextType =
      body.type === "TV_SERIES"
        ? "TV_SERIES"
        : body.type === "MOVIE"
          ? "MOVIE"
          : existing.type;

    const syncedReview =
      !nextIsUpcoming &&
      incomingReview &&
      foundersCutScore !== existing.foundersCutScore &&
      incomingReview === existing.foundersCutReview
        ? syncVerdictLineInReview(incomingReview, foundersCutScore, nextType)
        : incomingReview;

    // Auto-lock isPersonalReview = true whenever the Founder manually overrides the score
    // away from the platform formula OR manually unlocks an upcoming title early before release day
    // (unless explicitly set false in the payload), so automated batch jobs always respect manual overrides.
    const platformComputed = computeFoundersCutFromPlatforms(platformInputs);
    const manuallyOverrodeScore =
      !nextIsUpcoming &&
      Math.abs(foundersCutScore - existing.foundersCutScore) > 1e-6 &&
      (!platformComputed ||
        Math.abs(foundersCutScore - platformComputed.snappedScore) > 1e-6);

    const effectiveReleaseForLock =
      body.releaseDate !== undefined
        ? parseOptionalDate(body.releaseDate)
        : existing.releaseDate;
    const todayGmtIso = new Date().toISOString().slice(0, 10);
    const manuallyUnlockedEarly =
      existing.isUpcoming &&
      !nextIsUpcoming &&
      Boolean(
        effectiveReleaseForLock &&
          effectiveReleaseForLock.toISOString().slice(0, 10) > todayGmtIso
      );

    const nextIsPersonalReview =
      body.isPersonalReview !== undefined
        ? Boolean(body.isPersonalReview)
        : existing.isPersonalReview || manuallyOverrodeScore || manuallyUnlockedEarly;

    // Keep single-aired-season TV shows mirrored when Admin updates the main review/score
    let nextSeasonsPayload: object | undefined = Array.isArray(body.seasons)
      ? body.seasons
      : undefined;
    if (
      !nextSeasonsPayload &&
      nextType === "TV_SERIES" &&
      !nextIsUpcoming &&
      foundersCutScore > 0
    ) {
      const existingSeasons = parseStoredSeasons(existing.seasons);
      if (existingSeasons.length > 0) {
        const recalibrated = calibrateSeasonsForSeries({
          incomingSeasons: existingSeasons,
          existingSeasons,
          seriesFoundersCutScore: foundersCutScore,
          seriesFoundersCutReview: syncedReview,
          isSeriesUpcoming: false,
        });
        if (JSON.stringify(existingSeasons) !== JSON.stringify(recalibrated)) {
          nextSeasonsPayload = recalibrated as unknown as object;
        }
      }
    }

    const updated = await prisma.title.update({
      where: { id },
      data: {
        title: body.title ? String(body.title).trim() : existing.title,
        type: nextType,
        releaseYear: Number(body.releaseYear) || existing.releaseYear,
        releaseDate:
          body.releaseDate !== undefined
            ? parseOptionalDate(body.releaseDate)
            : existing.releaseDate,
        runtime:
          body.runtime !== undefined
            ? String(body.runtime).trim() || null
            : existing.runtime,
        status:
          body.status !== undefined
            ? String(body.status).trim() || null
            : existing.status,
        language: body.language ? String(body.language).trim() : existing.language,
        tagline:
          body.tagline !== undefined
            ? String(body.tagline).trim() || null
            : existing.tagline,
        certification:
          body.certification !== undefined
            ? String(body.certification).trim() || null
            : existing.certification,
        directorOrCreator:
          body.directorOrCreator !== undefined
            ? String(body.directorOrCreator).trim() || null
            : existing.directorOrCreator,
        networkOrStudio:
          body.networkOrStudio !== undefined
            ? String(body.networkOrStudio).trim() || null
            : existing.networkOrStudio,
        digitalReleaseDate:
          body.digitalReleaseDate !== undefined
            ? parseOptionalDate(body.digitalReleaseDate)
            : existing.digitalReleaseDate,
        seasons: nextSeasonsPayload,
        budget:
          body.budget !== undefined
            ? parseOptionalBigInt(body.budget)
            : existing.budget,
        revenue:
          body.revenue !== undefined
            ? parseOptionalBigInt(body.revenue)
            : existing.revenue,
        genres:
          body.genres !== undefined
            ? parseStringArray(body.genres)
            : existing.genres,
        castMembers:
          body.castMembers !== undefined
            ? parseStringArray(body.castMembers)
            : existing.castMembers,
        castDetails:
          Array.isArray(body.castDetails) && body.castDetails.length > 0
            ? body.castDetails
            : undefined,
        intro: body.intro !== undefined ? String(body.intro).trim() : existing.intro,
        posterUrl: body.posterUrl
          ? String(body.posterUrl).trim()
          : existing.posterUrl,
        backdropUrl:
          body.backdropUrl !== undefined
            ? String(body.backdropUrl).trim() || null
            : existing.backdropUrl,
        trailerKey:
          body.trailerKey !== undefined
            ? parseYouTubeKey(body.trailerKey)
            : existing.trailerKey,
        watchProviders:
          Array.isArray(body.watchProviders)
            ? body.watchProviders
            : undefined,
        isFeatured:
          nextIsUpcoming
            ? false
            : body.isFeatured !== undefined
              ? Boolean(body.isFeatured)
              : existing.isFeatured,
        isUpcoming: nextIsUpcoming,
        isPersonalReview: nextIsPersonalReview,
        hasFoundersCut: !nextIsUpcoming,
        foundersCutScore,
        foundersCutReview: syncedReview,
        ...(existing.foundersCutPublishedAt === null &&
        !nextIsUpcoming &&
        syncedReview
          ? { foundersCutPublishedAt: new Date() }
          : {}),
        ...platformInputs,
      },
    });

    // If an Upcoming title just became Reviewed & Live, notify everyone who tapped "Notify Me"!
    let notifiedUsers = 0;
    if (existing.isUpcoming && !updated.isUpcoming) {
      const notifResult = await dispatchReviewLiveNotifications(updated.id);
      notifiedUsers = notifResult.notifiedUsers;
    }

    return NextResponse.json({ title: toAdminTitle(updated), notifiedUsers });
  } catch (error) {
    console.error("PATCH /api/admin/titles/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update title." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const { id } = await context.params;
    await prisma.title.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/admin/titles/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete title." },
      { status: 500 }
    );
  }
}
