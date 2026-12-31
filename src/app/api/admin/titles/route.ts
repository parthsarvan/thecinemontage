import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { toAdminTitle } from "@/lib/serializers";
import {
  computeFoundersCutFromPlatforms,
  snapToSteppedScale,
} from "@/lib/scoring";
import { slugifyTitle } from "@/lib/slug";
import { parseYouTubeKey } from "@/lib/tmdb";
import { dispatchReviewLiveNotifications } from "@/lib/notifications";
import { calibrateSeasonsForSeries, parseStoredSeasons } from "@/lib/seasons";
import { attachPendingCriticImportsForTitle } from "@/lib/criticImporter";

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
    return value
      .map((item) => String(item).trim())
      .filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const titles = await prisma.title.findMany({
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({
    titles: titles.map(toAdminTitle),
  });
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const body = await request.json();
    const titleName = String(body.title ?? "").trim();
    const type = body.type === "TV_SERIES" ? "TV_SERIES" : "MOVIE";
    const releaseYear = Number(body.releaseYear) || new Date().getFullYear();
    const releaseDate = parseOptionalDate(body.releaseDate);
    const runtime = body.runtime ? String(body.runtime).trim() : null;
    const status = body.status ? String(body.status).trim() : null;
    const language = String(body.language ?? "English").trim() || "English";
    const tagline = body.tagline ? String(body.tagline).trim() : null;
    const certification = body.certification
      ? String(body.certification).trim()
      : null;
    const directorOrCreator = body.directorOrCreator
      ? String(body.directorOrCreator).trim()
      : null;
    const networkOrStudio = body.networkOrStudio
      ? String(body.networkOrStudio).trim()
      : null;
    const digitalReleaseDate = parseOptionalDate(body.digitalReleaseDate);
    const seasons = Array.isArray(body.seasons) ? body.seasons : undefined;
    const budget = parseOptionalBigInt(body.budget);
    const revenue = parseOptionalBigInt(body.revenue);
    const genres = parseStringArray(body.genres);
    const castMembers = parseStringArray(body.castMembers);
    const castDetails = Array.isArray(body.castDetails)
      ? body.castDetails
      : undefined;
    const watchProviders = Array.isArray(body.watchProviders)
      ? body.watchProviders
      : undefined;
    const intro = String(body.intro ?? "").trim();
    const posterUrl = String(body.posterUrl ?? "").trim();
    const backdropUrl = body.backdropUrl ? String(body.backdropUrl).trim() : null;
    const trailerKey = parseYouTubeKey(body.trailerKey);
    const isFeatured = Boolean(body.isFeatured);
    const isUpcoming = Boolean(body.isUpcoming);
    const isPersonalReview = Boolean(body.isPersonalReview);
    const tmdbId =
      body.tmdbId !== null && body.tmdbId !== undefined && body.tmdbId !== ""
        ? Number(body.tmdbId)
        : null;
    const imdbId = body.imdbId ? String(body.imdbId).trim() : null;
    const foundersCutReview = body.foundersCutReview
      ? String(body.foundersCutReview).trim()
      : null;

    if (!titleName || !intro || !posterUrl) {
      return NextResponse.json(
        { error: "Title, short intro, and poster are required." },
        { status: 400 }
      );
    }

    if (!isSafeMediaUrl(posterUrl) || (backdropUrl && !isSafeMediaUrl(backdropUrl))) {
      return NextResponse.json(
        { error: "Poster and backdrop URLs must use https:// or local /uploads/." },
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

    let foundersCutScore: number;
    if (isUpcoming) {
      foundersCutScore = 0;
    } else if (
      body.foundersCutScore !== null &&
      body.foundersCutScore !== undefined &&
      body.foundersCutScore !== ""
    ) {
      foundersCutScore = snapToSteppedScale(Number(body.foundersCutScore));
    } else {
      const generated = computeFoundersCutFromPlatforms(platformInputs);
      if (!generated) {
        return NextResponse.json(
          {
            error:
              "Enter at least one platform score and generate, or pick a Founder's Cut score directly.",
          },
          { status: 400 }
        );
      }
      foundersCutScore = generated.snappedScore;
    }

    const calibratedSeasons =
      type === "TV_SERIES" && seasons && seasons.length > 0
        ? calibrateSeasonsForSeries({
            incomingSeasons: parseStoredSeasons(seasons),
            seriesFoundersCutScore: foundersCutScore,
            isSeriesUpcoming: isUpcoming,
          })
        : null;

    // Check if this title already exists by imdbId or tmdbId (e.g. already listed under Coming Soon)
    const cleanTmdbId = tmdbId && !Number.isNaN(tmdbId) ? tmdbId : null;
    const lookupOr: Array<{ imdbId?: string; tmdbId?: number }> = [];
    if (imdbId) lookupOr.push({ imdbId });
    if (cleanTmdbId) lookupOr.push({ tmdbId: cleanTmdbId });

    if (lookupOr.length > 0) {
      const existing = await prisma.title.findFirst({
        where: { OR: lookupOr },
      });

      if (existing) {
        if (existing.isUpcoming) {
          // Seamlessly upgrade the existing Coming Soon record in place!
          const updated = await prisma.title.update({
            where: { id: existing.id },
            data: {
              tmdbId: cleanTmdbId ?? existing.tmdbId,
              imdbId: imdbId ?? existing.imdbId,
              title: titleName,
              type,
              releaseYear,
              releaseDate: releaseDate ?? existing.releaseDate,
              runtime: runtime ?? existing.runtime,
              status: status ?? existing.status,
              language,
              tagline: tagline ?? existing.tagline,
              certification: certification ?? existing.certification,
              directorOrCreator:
                directorOrCreator ?? existing.directorOrCreator,
              networkOrStudio: networkOrStudio ?? existing.networkOrStudio,
              digitalReleaseDate:
                digitalReleaseDate ?? existing.digitalReleaseDate,
              seasons:
                calibratedSeasons && calibratedSeasons.length > 0
                  ? (calibratedSeasons as unknown as object)
                  : undefined,
              budget: budget ?? existing.budget,
              revenue: revenue ?? existing.revenue,
              genres: genres.length > 0 ? genres : existing.genres,
              castMembers:
                castMembers.length > 0 ? castMembers : existing.castMembers,
              castDetails:
                castDetails && castDetails.length > 0 ? castDetails : undefined,
              intro,
              posterUrl,
              backdropUrl: backdropUrl ?? existing.backdropUrl,
              trailerKey: trailerKey ?? existing.trailerKey,
              watchProviders:
                watchProviders && watchProviders.length > 0
                  ? watchProviders
                  : undefined,
              isFeatured: isUpcoming ? false : isFeatured,
              isUpcoming,
              foundersCutScore,
              foundersCutReview,
              ...(existing.foundersCutPublishedAt === null &&
              !isUpcoming &&
              foundersCutReview
                ? { foundersCutPublishedAt: new Date() }
                : {}),
              isPersonalReview,
              ...platformInputs,
            },
          });

          let notifiedUsers = 0;
          if (!updated.isUpcoming) {
            const notifResult = await dispatchReviewLiveNotifications(updated.id);
            notifiedUsers = notifResult.notifiedUsers;
          }

          return NextResponse.json(
            {
              title: toAdminTitle(updated),
              notifiedUsers,
              upgradedFromUpcoming: true,
            },
            { status: 200 }
          );
        }

        return NextResponse.json(
          {
            error: `"${existing.title}" is already published in the catalog. Open it in the Catalog tab to edit its score or review.`,
          },
          { status: 409 }
        );
      }
    }

    // Ensure unique slug
    const baseSlug = slugifyTitle(titleName, releaseYear);
    let slug = baseSlug;
    let suffix = 2;
    while (await prisma.title.findUnique({ where: { slug } })) {
      slug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }

    const created = await prisma.title.create({
      data: {
        slug,
        tmdbId: cleanTmdbId,
        imdbId,
        title: titleName,
        type,
        releaseYear,
        releaseDate,
        runtime,
        status,
        language,
        tagline,
        certification,
        directorOrCreator,
        networkOrStudio,
        digitalReleaseDate,
        seasons:
          calibratedSeasons && calibratedSeasons.length > 0
            ? (calibratedSeasons as unknown as object)
            : seasons,
        budget,
        revenue,
        genres,
        castMembers,
        castDetails,
        intro,
        posterUrl,
        backdropUrl,
        trailerKey,
        watchProviders,
        isFeatured: isUpcoming ? false : isFeatured,
        isUpcoming,
        foundersCutScore,
        foundersCutReview,
        foundersCutPublishedAt:
          !isUpcoming && foundersCutReview ? new Date() : null,
        isPersonalReview,
        ...platformInputs,
      },
    });

    const attachedCriticReviews = await attachPendingCriticImportsForTitle(created);
    const finalCreated =
      attachedCriticReviews > 0
        ? (await prisma.title.findUnique({ where: { id: created.id } })) ?? created
        : created;

    return NextResponse.json(
      { title: toAdminTitle(finalCreated), attachedCriticReviews },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/admin/titles error:", error);
    return NextResponse.json(
      { error: "Failed to publish title." },
      { status: 500 }
    );
  }
}
