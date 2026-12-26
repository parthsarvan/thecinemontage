import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  generateSeasonReviewsWithGemini,
  GeminiRateLimitError,
  isGeminiConfigured,
} from "@/lib/aiReview";
import { isSeasonUpcoming, parseStoredSeasons } from "@/lib/seasons";
import { toAdminTitle } from "@/lib/serializers";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    if (!isGeminiConfigured()) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured in .env." },
        { status: 503 }
      );
    }

    const body = await request.json();
    const titleId = typeof body.titleId === "string" ? body.titleId.trim() : "";
    const forceRegenerate = Boolean(body.forceRegenerate);
    const onlySeasonNumber =
      body.seasonNumber !== undefined && body.seasonNumber !== null
        ? Number(body.seasonNumber)
        : null;

    if (!titleId) {
      return NextResponse.json(
        { error: "titleId is required." },
        { status: 400 }
      );
    }

    const title = await prisma.title.findUnique({ where: { id: titleId } });
    if (!title || title.type !== "TV_SERIES") {
      return NextResponse.json(
        { error: "TV Series not found." },
        { status: 404 }
      );
    }

    const seasons = parseStoredSeasons(title.seasons);
    if (seasons.length === 0) {
      return NextResponse.json(
        { error: "No seasons found for this series yet." },
        { status: 400 }
      );
    }

    const airedSeasons = seasons.filter((s) => !isSeasonUpcoming(s.airDate));

    // Single-aired-season series: mirror the main Founder's Cut review directly unless
    // Admin explicitly forced regeneration or targeted a specific season number.
    if (
      airedSeasons.length === 1 &&
      onlySeasonNumber === null &&
      !forceRegenerate &&
      title.foundersCutReview?.trim() &&
      !airedSeasons[0].isPersonalReview
    ) {
      const targetNum = airedSeasons[0].seasonNumber;
      const updatedSeasons = seasons.map((s) =>
        s.seasonNumber === targetNum
          ? { ...s, review: title.foundersCutReview!.trim(), isPersonalReview: false }
          : s
      );
      const updated = await prisma.title.update({
        where: { id: title.id },
        data: { seasons: updatedSeasons as unknown as object },
      });
      return NextResponse.json({
        title: toAdminTitle(updated),
        generatedCount: 1,
        model: "mirrored-from-main",
      });
    }

    const targets = seasons.filter((s) => {
      if (isSeasonUpcoming(s.airDate)) return false;
      if (onlySeasonNumber !== null) {
        return s.seasonNumber === onlySeasonNumber;
      }
      if (s.isPersonalReview) return false;
      if (!forceRegenerate && s.review && s.review.trim().length > 0) {
        return false;
      }
      return true;
    });

    if (targets.length === 0) {
      return NextResponse.json({
        title: toAdminTitle(title),
        generatedCount: 0,
        message: "All aired non-personal seasons already have reviews.",
      });
    }

    const result = await generateSeasonReviewsWithGemini({
      title: title.title,
      releaseYear: title.releaseYear,
      language: title.language,
      genres: title.genres,
      castMembers: title.castMembers,
      networkOrStudio: title.networkOrStudio,
      intro: title.intro,
      seriesFoundersCutScore: title.foundersCutScore,
      tmdbId: title.tmdbId,
      seasons: targets.map((s) => ({
        seasonNumber: s.seasonNumber,
        name: s.name,
        episodeCount: s.episodeCount,
        airDate: s.airDate,
        overview: s.overview ?? null,
        score: s.score ?? null,
        isPersonalReview: onlySeasonNumber !== null ? false : s.isPersonalReview,
      })),
    });

    const updatedSeasons = seasons.map((s) => {
      const nextReview = result.reviewsBySeason[s.seasonNumber];
      if (!nextReview) return s;
      return {
        ...s,
        review: nextReview,
        isPersonalReview: false,
      };
    });

    const updated = await prisma.title.update({
      where: { id: title.id },
      data: {
        seasons: updatedSeasons as unknown as object,
      },
    });

    return NextResponse.json({
      title: toAdminTitle(updated),
      generatedCount: result.generatedCount,
      model: result.model,
    });
  } catch (error) {
    if (error instanceof GeminiRateLimitError) {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    console.error("POST /api/admin/generate-season-reviews error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to generate season reviews.",
      },
      { status: 500 }
    );
  }
}
