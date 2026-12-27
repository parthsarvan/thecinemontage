import React from "react";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { PUBLIC_CARD_SELECT, toPublicCardTitle } from "@/lib/serializers";
import { ExploreClient } from "@/components/ExploreClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Explore & Filter — theCineMontage",
  description:
    "Filter Movies & TV Series by Genre, Language, Release Year, Watch Verdict, Cast, and Founder's Cut score.",
  alternates: { canonical: "/explore" },
};

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{
    type?: string;
    tier?: string;
    status?: string;
    window?: string;
    q?: string;
    genre?: string;
    language?: string;
    year?: string;
  }>;
}) {
  const params = await searchParams;
  const dbTitles = await prisma.title.findMany({
    select: PUBLIC_CARD_SELECT,
    orderBy: [{ releaseDate: "desc" }, { createdAt: "desc" }],
  });

  return (
    <ExploreClient
      initialTitles={dbTitles.map((row) => toPublicCardTitle(row))}
      initialType={params.type}
      initialTier={params.tier}
      initialStatus={params.status}
      initialWindow={params.window}
      initialQuery={params.q}
      initialGenre={params.genre}
      initialLanguage={params.language}
      initialYear={params.year}
    />
  );
}
