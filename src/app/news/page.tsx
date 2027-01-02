import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { getPaginatedNews, NEWS_CATEGORIES } from "@/lib/news";
import { prisma } from "@/lib/prisma";
import NewsFeedClient from "@/components/NewsFeedClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Cinema & TV News — Ad-Free | theCineMontage",
  description:
    "Curated, ad-free movie and TV series news across Hollywood, TV & Streaming, Bollywood, Asian, World Wide cinema, and Approved Critic Partner Outlets.",
};

export default async function NewsPage() {
  const [initialData, user] = await Promise.all([
    getPaginatedNews({
      category: "ALL",
      page: 1,
      pageSize: 28,
    }),
    getCurrentUser().catch(() => null),
  ]);

  let watchlistTitleIds: string[] = [];
  let trackingTitleIds: string[] = [];

  if (user) {
    const [watchlistRows, interestRows] = await Promise.all([
      prisma.watchlistItem.findMany({
        where: { userId: user.userId },
        select: { titleId: true },
      }),
      prisma.upcomingInterest.findMany({
        where: { userId: user.userId },
        select: { titleId: true },
      }),
    ]);
    watchlistTitleIds = watchlistRows.map((w) => w.titleId);
    trackingTitleIds = interestRows.map((i) => i.titleId);
  }

  return (
    <main className="min-h-screen bg-[#08090d]">
      <NewsFeedClient
        initialData={initialData}
        categories={NEWS_CATEGORIES}
        watchlistTitleIds={watchlistTitleIds}
        trackingTitleIds={trackingTitleIds}
      />
    </main>
  );
}
