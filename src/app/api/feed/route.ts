import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { PUBLIC_FEED_SELECT, toPublicCardTitle } from "@/lib/serializers";
import { buildHomeFeed } from "@/lib/feed";
import { isNativeIosAppUserAgent, recordTrafficHits } from "@/lib/analytics";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const typeParam = searchParams.get("type");

    // Fire-and-forget native iOS App traffic hit (zero latency impact)
    const ua = request.headers.get("user-agent");
    if (isNativeIosAppUserAgent(ua)) {
      const cfCountry = (request.headers.get("cf-ipcountry") || "").trim().toUpperCase();
      const bucket =
        typeParam === "MOVIE"
          ? "/movies"
          : typeParam === "TV_SERIES"
            ? "/series"
            : "/";
      const entries = [
        { kind: "TOTAL", key: "all" },
        { kind: "PAGE", key: bucket },
        { kind: "DEVICE", key: "iOS App" },
      ];
      if (/^[A-Z]{2}$/.test(cfCountry) && cfCountry !== "XX" && cfCountry !== "T1") {
        entries.push({ kind: "COUNTRY", key: cfCountry });
      }
      void recordTrafficHits(entries).catch(() => {});
    }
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
