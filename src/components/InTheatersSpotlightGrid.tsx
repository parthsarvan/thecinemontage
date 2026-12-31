"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Ticket, MapPin, ArrowRight } from "lucide-react";
import type { PublicTitleDTO } from "@/lib/serializers";
import { isMovieInTheatersForRegion } from "@/lib/feed";
import { PosterCard } from "./PosterCard";
import { PosterRow } from "./PosterRow";
import {
  TICKET_REGION_OPTIONS,
  resolveClientTicketRegion,
  saveTicketRegion,
  type TicketRegionCode,
} from "@/lib/ticketLinks";

export interface LatestSectionConfig {
  heading: string;
  titles: PublicTitleDTO[];
  latest30DayCount: number;
  seeAllHref: string;
  isMovieOnly: boolean;
}

interface InTheatersSpotlightGridProps {
  movies: PublicTitleDTO[];
  isMovieOnly?: boolean;
  initialRegion?: TicketRegionCode | null;
  latestSection?: LatestSectionConfig;
}

export function InTheatersSpotlightGrid({
  movies,
  isMovieOnly = false,
  initialRegion = null,
  latestSection,
}: InTheatersSpotlightGridProps) {
  const [region, setRegion] = useState<TicketRegionCode>(
    initialRegion ?? "GLOBAL"
  );

  useEffect(() => {
    setRegion(resolveClientTicketRegion(initialRegion));
  }, [initialRegion]);

  const handleRegionChange = (next: TicketRegionCode) => {
    setRegion(next);
    saveTicketRegion(next);
  };

  const regionCounts = useMemo(() => {
    const map: Record<TicketRegionCode, number> = {
      US: 0,
      IN: 0,
      GB: 0,
      GLOBAL: movies.length,
    };
    for (const m of movies) {
      if (isMovieInTheatersForRegion(m, "US")) map.US += 1;
      if (isMovieInTheatersForRegion(m, "IN")) map.IN += 1;
      if (isMovieInTheatersForRegion(m, "GB")) map.GB += 1;
    }
    return map;
  }, [movies]);

  // Filter strictly to selected market when synced regional movies exist; otherwise show all markets
  const { visibleMovies, totalForView, usingFallbackAll } = useMemo(() => {
    if (region !== "GLOBAL") {
      const matched = movies.filter((m) =>
        isMovieInTheatersForRegion(m, region)
      );
      if (matched.length > 0) {
        return {
          visibleMovies: matched.slice(0, 12),
          totalForView: matched.length,
          usingFallbackAll: false,
        };
      }
      return {
        visibleMovies: movies.slice(0, 12),
        totalForView: movies.length,
        usingFallbackAll: true,
      };
    }
    return {
      visibleMovies: movies.slice(0, 12),
      totalForView: movies.length,
      usingFallbackAll: false,
    };
  }, [movies, region]);

  const activeRegionLabel =
    TICKET_REGION_OPTIONS.find((r) => r.code === region)?.shortLabel ?? "Global";

  // Smart Visible-Only Dedup for Latest on theCineMontage:
  // Exclude ONLY the exact <= 12 movie cards currently displayed above in the selected region's
  // Movies in Theaters grid so zero cards repeat on screen AND zero new releases ever vanish!
  const dedupedLatestTitles = useMemo(() => {
    if (!latestSection) return [];
    const visibleIds = new Set(visibleMovies.map((m) => m.id));
    return latestSection.titles
      .filter((t) => !visibleIds.has(t.id))
      .slice(0, 30);
  }, [latestSection, visibleMovies]);

  if (movies.length === 0) return null;

  return (
    <>
    <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-20 sm:pt-24 md:pt-28 space-y-5">
      {/* Compact Static SEO H1 Value-Prop Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#0e111b]/80 px-4 py-2.5">
        <h1 className="text-xs sm:text-sm font-extrabold tracking-tight text-zinc-100">
          {isMovieOnly
            ? "100% Ad-Free Movie Verdicts — Know if it’s IMAX, Big Screen, Couch Night, or a Hard Pass in 10 seconds."
            : "100% Ad-Free Movie & TV Verdicts in 10 Seconds — Three Perspectives, One Honest 0–5 Scale."}
        </h1>
        <Link
          href="/why-cinemontage"
          className="shrink-0 text-[11px] font-bold text-yellow-300 hover:text-yellow-200 transition whitespace-nowrap"
        >
          How our 0–5 scale works →
        </Link>
      </div>

      {/* Section Header + Region Filter + Clean See All Link */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
              <Ticket className="h-2.5 w-2.5" />
              In Cinemas Now
            </span>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              Movies in Theaters
              {region !== "GLOBAL" && !usingFallbackAll ? ` (${activeRegionLabel})` : ""}
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-zinc-400">
            Ranked highest to lowest by{" "}
            <span className="text-yellow-300 font-semibold">
              theCineMontage (Founder&apos;s Cut)
            </span>{" "}
            · Top {visibleMovies.length} of {totalForView}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between md:justify-end gap-3 shrink-0">
          <div className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-[#10131d] p-1">
            <MapPin className="h-3.5 w-3.5 text-yellow-400 ml-2 mr-0.5 shrink-0" />
            {TICKET_REGION_OPTIONS.map((opt) => {
              const active = region === opt.code;
              const count = regionCounts[opt.code];
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => handleRegionChange(opt.code)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer whitespace-nowrap ${
                    active
                      ? "bg-yellow-400 text-black shadow-sm"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  {opt.shortLabel}
                  {count > 0 && opt.code !== "GLOBAL" ? ` (${count})` : ""}
                </button>
              );
            })}
          </div>

          <Link
            href="/book-tickets"
            className="inline-flex items-center gap-1 text-xs font-semibold text-yellow-400 hover:text-yellow-300 transition whitespace-nowrap"
          >
            See All
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Crisp 2-Row Grid (12 titles on desktop = 2 rows × 6 cards, highest -> lowest Founder's Cut) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5 sm:gap-4">
        {visibleMovies.map((movie) => (
          <PosterCard key={movie.id} title={movie} fluid />
        ))}
      </div>
    </section>

    {latestSection && dedupedLatestTitles.length > 0 && (
      <div className="mt-8">
        <PosterRow
          heading={latestSection.heading}
          subtitle={
            latestSection.latest30DayCount > dedupedLatestTitles.length
              ? `Showing ${dedupedLatestTitles.length} of ${latestSection.latest30DayCount} from the last 30 days · tap See All →`
              : latestSection.latest30DayCount >= 14
                ? `${latestSection.latest30DayCount} new releases from the last 30 days`
                : latestSection.latest30DayCount > 0
                  ? `Real latest releases — ${latestSection.latest30DayCount} from the last 30 days & this year`
                  : `Newest ${latestSection.isMovieOnly ? "Movies" : "Movies & TV Series"} sorted by release date`
          }
          titles={dedupedLatestTitles}
          seeAllHref={latestSection.seeAllHref}
        />
      </div>
    )}
    </>
  );
}
