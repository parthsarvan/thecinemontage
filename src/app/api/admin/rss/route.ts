import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { fetchRssReviewRadar } from "@/lib/rss";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const items = await fetchRssReviewRadar({
      sources: ["IGN", "INDIAN_EXPRESS", "BOLLYWOOD_HUNGAMA"],
      fetchIndianExpressRatings: true,
      maxItemsPerSource: 10,
    });

    // Cross-reference with existing catalog titles for quick status badges
    const existingTitles = await prisma.title.findMany({
      select: { id: true, slug: true, title: true },
    });

    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
    const titleLookup = new Map<string, { id: string; slug: string }>();
    for (const t of existingTitles) {
      titleLookup.set(norm(t.title), { id: t.id, slug: t.slug });
    }

    const annotated = items.map((item) => {
      const matched = titleLookup.get(norm(item.cleanTitle)) ?? null;
      return {
        ...item,
        inCatalogId: matched?.id ?? null,
        inCatalogSlug: matched?.slug ?? null,
      };
    });

    return NextResponse.json({ items: annotated });
  } catch (error) {
    console.error("GET /api/admin/rss error:", error);
    return NextResponse.json(
      { error: "Failed to fetch live RSS Review Radar." },
      { status: 500 }
    );
  }
}
