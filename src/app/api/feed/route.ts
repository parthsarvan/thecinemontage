import { NextResponse } from "next/server";
import { getCachedFeedBundle, type FeedMode } from "@/lib/feedCache";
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
    const mode: FeedMode =
      typeParam === "MOVIE" || typeParam === "TV_SERIES" ? typeParam : "ALL";

    const { feed } = await getCachedFeedBundle(mode);
    return NextResponse.json(
      { feed },
      {
        headers: {
          "Cache-Control": "public, max-age=30, stale-while-revalidate=60",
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
