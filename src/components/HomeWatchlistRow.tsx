"use client";

import React from "react";
import { useAuth } from "./AuthProvider";
import { PosterRow } from "./PosterRow";
import type { MediaType } from "@/lib/scoring";

interface HomeWatchlistRowProps {
  mediaType?: MediaType;
}

export function HomeWatchlistRow({ mediaType }: HomeWatchlistRowProps) {
  const { user, watchlistTitles } = useAuth();

  if (!user) return null;

  const titles = mediaType
    ? watchlistTitles.filter((t) => t.type === mediaType)
    : watchlistTitles;

  if (titles.length === 0) return null;

  const heading =
    mediaType === "MOVIE"
      ? "My Movie Watchlist"
      : mediaType === "TV_SERIES"
        ? "My Series Watchlist"
        : "My Watchlist";

  return (
    <PosterRow
      heading={heading}
      subtitle="Titles you saved for later"
      titles={titles}
      seeAllHref="/account#watchlist"
    />
  );
}
