import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isTmdbConfigured, searchTmdb } from "@/lib/tmdb";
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
    const q = searchParams.get("q")?.trim() ?? "";
    const type: MediaType =
      searchParams.get("type") === "TV_SERIES" ? "TV_SERIES" : "MOVIE";

    if (q.length < 2) {
      return NextResponse.json({ results: [] });
    }

    const results = await searchTmdb(q, type);
    return NextResponse.json({ results });
  } catch (error) {
    console.error("TMDB search error:", error);
    return NextResponse.json(
      { error: "Failed to search TMDB." },
      { status: 500 }
    );
  }
}
