import React from "react";
import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { PUBLIC_CARD_SELECT, toPublicCardTitle } from "@/lib/serializers";
import { ExploreClient } from "@/components/ExploreClient";
import { sortUpcomingCriticsFirst } from "@/lib/feed";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Explore & Filter — theCineMontage",
  description:
    "Filter Movies & TV Series by Genre, Language, Release Year, Watch Verdict, Cast, and Founder's Cut score.",
  alternates: { canonical: "/explore" },
};

const DAY_MS = 24 * 60 * 60 * 1000;

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{
    type?: string;
    tier?: string;
    source?: string;
    status?: string;
    window?: string;
    q?: string;
    genre?: string;
    language?: string;
    year?: string;
  }>;
}) {
  const params = await searchParams;
  const now = new Date();
  const nowMs = now.getTime();

  const normalizedType =
    params.type === "MOVIE" || params.type === "TV_SERIES" ? params.type : undefined;
  const normalizedSource =
    params.source?.toLowerCase() === "critics" ? "CRITICS" : "FOUNDERS";
  const normalizedStatus =
    params.status?.toLowerCase() === "upcoming"
      ? "UPCOMING"
      : params.status?.toLowerCase() === "all"
        ? "ALL"
        : "RELEASED";
  const normalizedWindow =
    params.window?.toLowerCase() === "30d"
      ? "30d"
      : params.window?.toLowerCase() === "60d"
        ? "60d"
        : undefined;
  const normalizedTier = params.tier?.toLowerCase();

  // Push smart WHERE filters straight into PostgreSQL so clicking "See All" on any row
  // only fetches and serializes titles matching that exact row (80-95% smaller payload!).
  const where: Prisma.TitleWhereInput = {};
  let isServerFiltered = false;

  if (normalizedType) {
    where.type = normalizedType;
    isServerFiltered = true;
  }

  if (normalizedStatus === "UPCOMING") {
    where.isUpcoming = true;
    isServerFiltered = true;
  } else if (normalizedStatus === "RELEASED") {
    where.isUpcoming = false;
    isServerFiltered = true;
  }

  if (normalizedStatus !== "UPCOMING" && normalizedWindow) {
    const windowDays = normalizedWindow === "30d" ? 30 : 60;
    where.releaseDate = {
      gte: new Date(nowMs - windowDays * DAY_MS),
      lte: new Date(nowMs + 7 * DAY_MS),
    };
    isServerFiltered = true;
  }

  if (normalizedSource === "CRITICS") {
    where.criticScore = { not: null };
    isServerFiltered = true;
  }

  if (normalizedStatus !== "UPCOMING" && normalizedTier) {
    const scoreRange =
      normalizedTier === "premium"
        ? { gte: 4.0 }
        : normalizedTier === "theater"
          ? { gte: 3.5, lte: 3.7 }
          : normalizedTier === "flex"
            ? { gte: 3.0, lte: 3.3 }
            : normalizedTier === "home"
              ? { gte: 2.0, lte: 2.7 }
              : normalizedTier === "skip"
                ? { lte: 1.7 }
                : null;

    if (scoreRange) {
      if (normalizedSource === "CRITICS") {
        where.criticScore = scoreRange;
      } else {
        where.foundersCutScore = scoreRange;
      }
      isServerFiltered = true;
    }
  }

  const orderBy: Prisma.TitleOrderByWithRelationInput[] =
    normalizedStatus === "UPCOMING"
      ? [{ releaseDate: "asc" }, { notifyCount: "desc" }]
      : normalizedSource === "CRITICS"
        ? [{ criticScore: "desc" }, { criticReviewCount: "desc" }, { releaseDate: "desc" }]
        : normalizedTier && normalizedTier !== "skip"
          ? [{ foundersCutScore: "desc" }, { releaseDate: "desc" }]
          : [{ releaseDate: "desc" }, { createdAt: "desc" }];

  const [dbTitles, totalCatalogCount, totalUpcomingCount] = await Promise.all([
    prisma.title.findMany({
      where,
      select: PUBLIC_CARD_SELECT,
      orderBy,
    }),
    prisma.title.count(),
    prisma.title.count({ where: { isUpcoming: true } }),
  ]);

  const clientKey = [
    params.type ?? "",
    params.tier ?? "",
    params.source ?? "",
    params.status ?? "",
    params.window ?? "",
    params.q ?? "",
    params.genre ?? "",
    params.language ?? "",
    params.year ?? "",
  ].join("|");

  const initialTitles = dbTitles.map((row) => toPublicCardTitle(row));
  if (normalizedStatus === "UPCOMING") {
    initialTitles.sort(sortUpcomingCriticsFirst);
  }

  return (
    <ExploreClient
      key={clientKey}
      initialTitles={initialTitles}
      totalCatalogCount={totalCatalogCount}
      totalUpcomingCount={totalUpcomingCount}
      isServerFiltered={isServerFiltered}
      initialType={params.type}
      initialTier={params.tier}
      initialSource={params.source}
      initialStatus={params.status}
      initialWindow={params.window}
      initialQuery={params.q}
      initialGenre={params.genre}
      initialLanguage={params.language}
      initialYear={params.year}
    />
  );
}
