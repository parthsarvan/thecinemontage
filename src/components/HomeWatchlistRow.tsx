"use client";

import React, { useEffect, useState } from "react";
import { useAuth } from "./AuthProvider";
import { PosterRow } from "./PosterRow";
import type { PublicTitleDTO } from "@/lib/serializers";
import type { MediaType } from "@/lib/scoring";

interface HomeWatchlistRowProps {
  mediaType?: MediaType;
}

export function HomeWatchlistRow({ mediaType }: HomeWatchlistRowProps) {
  const { user, loading } = useAuth();
  const [titles, setTitles] = useState<PublicTitleDTO[]>([]);

  useEffect(() => {
    if (loading || !user) {
      setTitles([]);
      return;
    }
    fetch("/api/watchlist", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.titles) {
          const filtered = mediaType
            ? (data.titles as PublicTitleDTO[]).filter(
                (t) => t.type === mediaType
              )
            : (data.titles as PublicTitleDTO[]);
          setTitles(filtered);
        }
      })
      .catch(() => {});
  }, [user, loading, mediaType]);

  if (!user || titles.length === 0) return null;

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
