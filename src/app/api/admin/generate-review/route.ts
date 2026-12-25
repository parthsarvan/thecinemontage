import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  generateCineMontageReview,
  GeminiRateLimitError,
  isGeminiConfigured,
} from "@/lib/aiReview";
import { snapToSteppedScale, type MediaType } from "@/lib/scoring";

function parseStringList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((v) => String(v ?? "").trim())
      .filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Forbidden — Admin access required." },
      { status: 403 }
    );
  }

  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        error:
          "Gemini AI is not configured on this server (missing GEMINI_API_KEY).",
      },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;

    const title = String(body.title ?? "").trim();
    if (!title) {
      return NextResponse.json(
        { error: "Enter or auto-fill a title first before generating a review." },
        { status: 400 }
      );
    }

    const rawScore = Number(body.foundersCutScore);
    if (
      body.foundersCutScore === null ||
      body.foundersCutScore === undefined ||
      body.foundersCutScore === "" ||
      Number.isNaN(rawScore)
    ) {
      return NextResponse.json(
        {
          error:
            "Set or generate The Founder's Cut Score first so the review tone matches your verdict.",
        },
        { status: 400 }
      );
    }

    const score = snapToSteppedScale(rawScore);
    const type: MediaType =
      body.type === "TV_SERIES" ? "TV_SERIES" : "MOVIE";
    const releaseYear =
      Number(body.releaseYear) || new Date().getFullYear();
    const language = String(body.language ?? "English").trim() || "English";
    const runtime = body.runtime ? String(body.runtime).trim() : null;
    const intro =
      String(body.intro ?? "").trim() ||
      `A ${releaseYear} ${language} ${type === "TV_SERIES" ? "TV series" : "movie"} titled ${title}.`;
    const genres = parseStringList(body.genres);
    const castMembers = parseStringList(body.castMembers);
    const watchProviderNames = parseStringList(body.watchProviderNames);
    const tmdbId =
      body.tmdbId !== null && body.tmdbId !== undefined && body.tmdbId !== ""
        ? Number(body.tmdbId)
        : null;
    const founderNotes = body.founderNotes
      ? String(body.founderNotes).trim()
      : null;

    const result = await generateCineMontageReview({
      title,
      type,
      releaseYear,
      language,
      runtime,
      genres,
      castMembers,
      intro,
      foundersCutScore: score,
      tmdbId: tmdbId && !Number.isNaN(tmdbId) ? tmdbId : null,
      watchProviderNames,
      founderNotes,
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof GeminiRateLimitError) {
      return NextResponse.json(
        {
          error:
            "Gemini Free Tier rate limit reached. Wait a minute and try again.",
        },
        { status: 429 }
      );
    }
    const message =
      err instanceof Error ? err.message : "Failed to generate review.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
