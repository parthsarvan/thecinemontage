import React from "react";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { PUBLIC_CARD_SELECT, toPublicCardTitle } from "@/lib/serializers";
import { isMovieInTheatersNow, getReleaseTimestamp } from "@/lib/feed";
import { getServerTicketRegion } from "@/lib/serverRegion";
import { BookTicketsClient } from "@/components/BookTicketsClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Movies in Theaters & Find Showtimes — theCineMontage",
  description:
    "See every movie playing in theaters right now, ranked by whether it deserves IMAX, Big Screen, or waiting for OTT — with quick links to local showtimes and popular theaters.",
  alternates: { canonical: "/book-tickets" },
};

export default async function BookTicketsPage() {
  const [dbMovies, initialRegion] = await Promise.all([
    prisma.title.findMany({
      where: {
        type: "MOVIE",
        isUpcoming: false,
      },
      select: PUBLIC_CARD_SELECT,
      orderBy: [{ releaseDate: "desc" }, { createdAt: "desc" }],
    }),
    getServerTicketRegion(),
  ]);

  const now = new Date();
  const inTheatersMovies = dbMovies
    .map((row) => toPublicCardTitle(row))
    .filter((movie) => isMovieInTheatersNow(movie, now))
    .sort((a, b) => {
      if (Math.abs(b.foundersCutScore - a.foundersCutScore) > 1e-6) {
        return b.foundersCutScore - a.foundersCutScore;
      }
      return getReleaseTimestamp(b) - getReleaseTimestamp(a);
    });

  return (
    <BookTicketsClient
      movies={inTheatersMovies}
      initialRegion={initialRegion}
    />
  );
}
