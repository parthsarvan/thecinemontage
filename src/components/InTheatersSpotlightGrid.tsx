"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Ticket,
  MapPin,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import type { PublicTitleDTO } from "@/lib/serializers";
import { getReleaseTimestamp, isMovieInTheatersForRegion } from "@/lib/feed";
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

type TheaterSortMode = "latest" | "top_rated";

export function InTheatersSpotlightGrid({
  movies,
  isMovieOnly = false,
  initialRegion = null,
  latestSection,
}: InTheatersSpotlightGridProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [region, setRegion] = useState<TicketRegionCode>(
    initialRegion ?? "GLOBAL"
  );
  const [sortBy, setSortBy] = useState<TheaterSortMode>("latest");

  useEffect(() => {
    setRegion(resolveClientTicketRegion(initialRegion));
  }, [initialRegion]);

  const scrollToStart = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ left: 0, behavior: "smooth" });
    }
  };

  const handleRegionChange = (next: TicketRegionCode) => {
    setRegion(next);
    saveTicketRegion(next);
    scrollToStart();
  };

  const handleSortChange = (next: TheaterSortMode) => {
    setSortBy(next);
    scrollToStart();
  };

  const scrollByAmount = (direction: "left" | "right") => {
    if (!scrollRef.current) return;
    const distance = scrollRef.current.clientWidth * 0.78;
    scrollRef.current.scrollBy({
      left: direction === "left" ? -distance : distance,
      behavior: "smooth",
    });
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

  // Filter to selected market (fallback to all markets only if a market has 0 movies),
  // then sort by Release Date (Latest, default) or Founder's Cut (Top Rated).
  const { sortedMovies, usingFallbackAll } = useMemo(() => {
    let base: PublicTitleDTO[] = movies;
    let fallback = false;
    if (region !== "GLOBAL") {
      const matched = movies.filter((m) =>
        isMovieInTheatersForRegion(m, region)
      );
      if (matched.length > 0) {
        base = matched;
      } else {
        fallback = true;
      }
    }

    const sorted = [...base].sort((a, b) => {
      if (sortBy === "latest") {
        const diff = getReleaseTimestamp(b) - getReleaseTimestamp(a);
        if (diff !== 0) return diff;
        return b.foundersCutScore - a.foundersCutScore;
      }
      if (Math.abs(b.foundersCutScore - a.foundersCutScore) > 1e-6) {
        return b.foundersCutScore - a.foundersCutScore;
      }
      return getReleaseTimestamp(b) - getReleaseTimestamp(a);
    });

    return { sortedMovies: sorted, usingFallbackAll: fallback };
  }, [movies, region, sortBy]);

  const activeRegionLabel =
    TICKET_REGION_OPTIONS.find((r) => r.code === region)?.shortLabel ?? "Global";

  // Because ALL movies in theaters for the selected region are directly browsable inside
  // the 2-row horizontal slider above, exclude ALL of them from Latest on theCineMontage
  // so zero titles ever duplicate between Movies in Theaters and Latest.
  const dedupedLatestTitles = useMemo(() => {
    if (!latestSection) return [];
    const activeTheaterIds = new Set(sortedMovies.map((m) => m.id));
    return latestSection.titles
      .filter((t) => !activeTheaterIds.has(t.id))
      .slice(0, 30);
  }, [latestSection, sortedMovies]);

  const useTwoRows = sortedMovies.length > 6;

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

      {/* Section Header + Region Filter + Latest/Top Rated Toggle + Scroll Arrows */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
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
            {sortBy === "latest" ? (
              <>
                Newest theatrical releases first ·{" "}
                <span className="text-zinc-200 font-semibold">
                  {sortedMovies.length} playing now
                </span>
              </>
            ) : (
              <>
                Ranked highest to lowest by{" "}
                <span className="text-yellow-300 font-semibold">
                  theCineMontage (Founder&apos;s Cut)
                </span>{" "}
                · {sortedMovies.length} playing now
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2.5 shrink-0">
          {/* Region Switcher */}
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

          {/* Sort Toggle: Latest (default) | Top Rated */}
          <div
            className="inline-flex items-center gap-0.5 rounded-full border border-white/10 bg-[#10131d] p-1"
            role="group"
            aria-label="Sort movies in theaters"
          >
            <button
              type="button"
              onClick={() => handleSortChange("latest")}
              className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer whitespace-nowrap ${
                sortBy === "latest"
                  ? "bg-emerald-400/20 text-emerald-200 border border-emerald-400/40"
                  : "text-zinc-400 hover:text-white border border-transparent"
              }`}
            >
              Latest
            </button>
            <button
              type="button"
              onClick={() => handleSortChange("top_rated")}
              className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer whitespace-nowrap ${
                sortBy === "top_rated"
                  ? "bg-yellow-400/20 text-yellow-200 border border-yellow-400/40"
                  : "text-zinc-400 hover:text-white border border-transparent"
              }`}
            >
              Top Rated
            </button>
          </div>

          {/* See All + Horizontal Scroll Arrows */}
          <div className="flex items-center gap-1.5">
            <Link
              href="/book-tickets"
              className="inline-flex items-center gap-1 text-xs font-semibold text-yellow-400 hover:text-yellow-300 transition whitespace-nowrap mr-1"
            >
              See All
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => scrollByAmount("left")}
              className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/15 hover:text-white transition cursor-pointer"
              aria-label="Scroll movies in theaters left"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollByAmount("right")}
              className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/15 hover:text-white transition cursor-pointer"
              aria-label="Scroll movies in theaters right"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Crisp 2-Row Horizontal Scrollable Grid (all regional theatrical movies accessible without leaving Home) */}
      <div
        ref={scrollRef}
        className={`no-scrollbar grid ${
          useTwoRows ? "grid-rows-2" : "grid-rows-1"
        } grid-flow-col auto-cols-[156px] sm:auto-cols-[188px] lg:auto-cols-[190px] gap-3.5 sm:gap-4 overflow-x-auto snap-x snap-mandatory pb-3 pt-1`}
      >
        {sortedMovies.map((movie) => (
          <div key={movie.id} className="snap-start">
            <PosterCard title={movie} fluid />
          </div>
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
