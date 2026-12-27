import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { PUBLIC_FEED_SELECT, toPublicCardTitle } from "@/lib/serializers";
import { buildHomeFeed } from "@/lib/feed";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const typeParam = searchParams.get("type");
    const where =
      typeParam === "MOVIE" || typeParam === "TV_SERIES"
        ? { type: typeParam as "MOVIE" | "TV_SERIES" }
        : {};

    const dbTitles = await prisma.title.findMany({
      where,
      select: PUBLIC_FEED_SELECT,
      orderBy: [{ releaseDate: "desc" }, { createdAt: "desc" }],
    });
    const feed = buildHomeFeed(
      dbTitles.map((row) => toPublicCardTitle(row, { includeCompactSeasons: true }))
    );
    return NextResponse.json(
      { feed },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error) {
    console.error("GET /api/feed error:", error);
    return NextResponse.json(
      { error: "Failed to load feed." },
      { status: 500 }
    );
  }
}
