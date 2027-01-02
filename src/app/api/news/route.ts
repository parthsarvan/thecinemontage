import { NextRequest, NextResponse } from "next/server";
import { getPaginatedNews, NEWS_CATEGORIES } from "@/lib/news";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category") || "ALL";
    const q = searchParams.get("q") || "";
    const page = Number(searchParams.get("page") || "1");
    const limit = Number(searchParams.get("limit") || "24");

    const result = await getPaginatedNews({
      category,
      q,
      page: Number.isFinite(page) ? page : 1,
      pageSize: Number.isFinite(limit) ? limit : 24,
    });

    return NextResponse.json(
      {
        ...result,
        categories: NEWS_CATEGORIES,
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=120, stale-while-revalidate=300",
        },
      }
    );
  } catch (error) {
    console.error("GET /api/news error:", error);
    return NextResponse.json(
      { error: "Unable to load news feed right now." },
      { status: 500 }
    );
  }
}
