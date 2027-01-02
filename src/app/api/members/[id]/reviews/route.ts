import { NextResponse } from "next/server";
import {
  loadPaginatedMemberReviews,
  type MemberReviewSortMode,
  type MemberReviewTierFilter,
} from "@/lib/memberProfile";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const page = Number(searchParams.get("page") || "1") || 1;
    const limit = Number(searchParams.get("limit") || "24") || 24;
    const rawTab = (searchParams.get("tab") || "ALL").toUpperCase();
    const tab =
      rawTab === "MOVIE" || rawTab === "TV_SERIES" ? rawTab : "ALL";
    const q = searchParams.get("q") || "";
    const writtenOnly = searchParams.get("writtenOnly") === "true";

    const rawTier = searchParams.get("tier") || "ALL";
    const allowedTiers: MemberReviewTierFilter[] = [
      "ALL",
      "4.0+",
      "3.5+",
      "3.0+",
      "2.0+",
      "BELOW_2",
    ];
    const tier: MemberReviewTierFilter = allowedTiers.includes(
      rawTier as MemberReviewTierFilter
    )
      ? (rawTier as MemberReviewTierFilter)
      : "ALL";

    const rawSort = searchParams.get("sort") || "release_newest";
    const allowedSorts: MemberReviewSortMode[] = [
      "release_newest",
      "release_oldest",
      "newest",
      "highest",
      "lowest",
      "az",
    ];
    const sort: MemberReviewSortMode = allowedSorts.includes(
      rawSort as MemberReviewSortMode
    )
      ? (rawSort as MemberReviewSortMode)
      : "release_newest";

    const result = await loadPaginatedMemberReviews({
      memberId: id,
      page,
      pageSize: limit,
      tab,
      q,
      tier,
      sort,
      writtenOnly,
    });

    if (!result) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    return NextResponse.json(result, {
      headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=60" },
    });
  } catch (error) {
    console.error("GET /api/members/[id]/reviews error:", error);
    return NextResponse.json(
      { error: "Failed to load member reviews." },
      { status: 500 }
    );
  }
}
