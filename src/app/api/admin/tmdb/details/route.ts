import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  getTmdbFullDetails,
  isOmdbConfigured,
  isTmdbConfigured,
} from "@/lib/tmdb";
import type { MediaType } from "@/lib/scoring";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    if (!isTmdbConfigured()) {
      return NextResponse.json(
        { error: "TMDB API credentials are not configured in .env." },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const tmdbId = Number(searchParams.get("tmdbId"));
    const type: MediaType =
      searchParams.get("type") === "TV_SERIES" ? "TV_SERIES" : "MOVIE";

    if (!tmdbId || Number.isNaN(tmdbId)) {
      return NextResponse.json(
        { error: "Valid tmdbId is required." },
        { status: 400 }
      );
    }

    const details = await getTmdbFullDetails(tmdbId, type);
    return NextResponse.json({
      details,
      omdbConfigured: isOmdbConfigured(),
    });
  } catch (error) {
    console.error("TMDB details error:", error);
    return NextResponse.json(
      { error: "Failed to fetch TMDB title details." },
      { status: 500 }
    );
  }
}
