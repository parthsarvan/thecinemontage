import { NextResponse } from "next/server";
import {
  getPaginatedPublicationReviews,
  getPublicationSummaryBySlug,
  type PublicationReviewSort,
} from "@/lib/publications";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const summary = await getPublicationSummaryBySlug(slug);
    if (!summary) {
      return NextResponse.json({ error: "Publication not found." }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const page = Number(searchParams.get("page") || "1") || 1;
    const limit = Number(searchParams.get("limit") || "24") || 24;
    const typeParam = (searchParams.get("type") || "ALL").toUpperCase();
    const mediaType =
      typeParam === "MOVIE" || typeParam === "TV_SERIES" ? typeParam : "ALL";
    const writerId = searchParams.get("writer") || "ALL";
    const q = searchParams.get("q") || "";
    const rawSort = searchParams.get("sort") || "release_newest";
    const allowedSorts: PublicationReviewSort[] = [
      "release_newest",
      "release_oldest",
      "newest_reviewed",
      "highest",
      "lowest",
    ];
    const sort: PublicationReviewSort = allowedSorts.includes(
      rawSort as PublicationReviewSort
    )
      ? (rawSort as PublicationReviewSort)
      : "release_newest";

    const result = await getPaginatedPublicationReviews({
      contributorIds: summary.contributors.map((c) => c.id),
      page,
      pageSize: limit,
      mediaType,
      writerId,
      q,
      sort,
    });

    return NextResponse.json(result, {
      headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=60" },
    });
  } catch (error) {
    console.error("GET /api/publications/[slug]/reviews error:", error);
    return NextResponse.json(
      { error: "Failed to load publication reviews." },
      { status: 500 }
    );
  }
}
