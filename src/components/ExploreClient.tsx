"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Search, SlidersHorizontal, X, RotateCcw, Loader2, Star } from "lucide-react";
import type { PublicTitleDTO } from "@/lib/serializers";
import type { VerdictTier } from "@/lib/scoring";
import { getReleaseTimestamp } from "@/lib/feed";
import { findClosestTitleMatches, scoreTitleSearchMatch } from "@/lib/search";
import { PosterCard } from "./PosterCard";

interface ExploreClientProps {
  initialTitles: PublicTitleDTO[];
  totalCatalogCount?: number;
  totalUpcomingCount?: number;
  isServerFiltered?: boolean;
  initialType?: string;
  initialTier?: string;
  initialSource?: string;
  initialStatus?: string;
  initialWindow?: string;
  initialQuery?: string;
  initialGenre?: string;
  initialLanguage?: string;
  initialYear?: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const INITIAL_VISIBLE_COUNT = 48;

const TIER_FILTERS: Array<{ id: VerdictTier | "ALL"; label: string }> = [
  { id: "ALL", label: "All Verdicts" },
  { id: "premium", label: "4.0+ • IMAX / Must-Watch" },
  { id: "theater", label: "3.5+ • Big Screen / Binge" },
  { id: "flex", label: "3.0+ • Theater / Weekend" },
  { id: "home", label: "2.0+ • Couch / Optional" },
  { id: "skip", label: "Below 2.0 • Hard Pass" },
];

export function ExploreClient({
  initialTitles,
  totalCatalogCount,
  totalUpcomingCount,
  isServerFiltered = false,
  initialType = "ALL",
  initialTier = "ALL",
  initialSource = "founders",
  initialStatus = "released",
  initialWindow = "ALL",
  initialQuery = "",
  initialGenre = "ALL",
  initialLanguage = "ALL",
  initialYear = "ALL",
}: ExploreClientProps) {
  const normalizedInitSource =
    initialSource?.toLowerCase() === "critics" ? "CRITICS" : "FOUNDERS";
  const normalizedInitStatus =
    initialStatus?.toLowerCase() === "upcoming"
      ? "UPCOMING"
      : initialStatus?.toLowerCase() === "all"
        ? "ALL"
        : "RELEASED";
  const normalizedInitWindow =
    initialWindow?.toLowerCase() === "30d"
      ? "30d"
      : initialWindow?.toLowerCase() === "60d"
        ? "60d"
        : "ALL";
  const normalizedInitType = initialType || "ALL";
  const normalizedInitTier = initialTier || "ALL";

  const [titles, setTitles] = useState<PublicTitleDTO[]>(initialTitles);
  const [hasFullCatalog, setHasFullCatalog] = useState<boolean>(!isServerFiltered);
  const [isLoadingFullCatalog, setIsLoadingFullCatalog] = useState<boolean>(false);
  const fullCatalogFetchStarted = useRef<boolean>(false);

  const [sourceFilter, setSourceFilter] = useState<"FOUNDERS" | "CRITICS">(
    normalizedInitSource
  );
  const [statusFilter, setStatusFilter] = useState<"RELEASED" | "UPCOMING" | "ALL">(
    normalizedInitStatus
  );
  const [windowFilter, setWindowFilter] = useState<"ALL" | "30d" | "60d">(
    normalizedInitWindow
  );
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_VISIBLE_COUNT);
  const [typeFilter, setTypeFilter] = useState<string>(normalizedInitType);
  const [tierFilter, setTierFilter] = useState<string>(normalizedInitTier);
  const [genreFilter, setGenreFilter] = useState<string>(initialGenre || "ALL");
  const [languageFilter, setLanguageFilter] = useState<string>(
    initialLanguage || "ALL"
  );
  const [yearFilter, setYearFilter] = useState<string>(initialYear || "ALL");
  const [query, setQuery] = useState<string>(initialQuery || "");
  const [sortBy, setSortBy] = useState<
    "release" | "founders" | "critics" | "room" | "added"
  >(
    normalizedInitSource === "CRITICS"
      ? "critics"
      : normalizedInitTier !== "ALL" && normalizedInitTier !== "skip"
        ? "founders"
        : "release"
  );

  // Lazy-load the full catalog ONLY if the user widens/changes filters beyond the fast initial See All slice
  const ensureFullCatalog = useCallback(async () => {
    if (hasFullCatalog || fullCatalogFetchStarted.current) return;
    fullCatalogFetchStarted.current = true;
    setIsLoadingFullCatalog(true);
    try {
      const res = await fetch("/api/titles?includeUpcoming=true", {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.titles)) {
          setTitles(data.titles);
          setHasFullCatalog(true);
        }
      }
    } catch {
      fullCatalogFetchStarted.current = false;
    } finally {
      setIsLoadingFullCatalog(false);
    }
  }, [hasFullCatalog]);

  useEffect(() => {
    if (hasFullCatalog) return;
    const widenedBeyondServerSlice =
      sourceFilter !== normalizedInitSource ||
      statusFilter !== normalizedInitStatus ||
      windowFilter !== normalizedInitWindow ||
      typeFilter !== normalizedInitType ||
      tierFilter !== normalizedInitTier;
    if (widenedBeyondServerSlice) {
      void ensureFullCatalog();
    }
  }, [
    hasFullCatalog,
    sourceFilter,
    statusFilter,
    windowFilter,
    typeFilter,
    tierFilter,
    normalizedInitSource,
    normalizedInitStatus,
    normalizedInitWindow,
    normalizedInitType,
    normalizedInitTier,
    ensureFullCatalog,
  ]);

  // Dynamically derive available Genres, Languages, and Years from loaded titles
  const { availableGenres, availableLanguages, availableYears } = useMemo(() => {
    const genreSet = new Set<string>();
    const langSet = new Set<string>();
    const yearSet = new Set<number>();

    for (const t of titles) {
      t.genres.forEach((g) => genreSet.add(g));
      if (t.language) langSet.add(t.language);
      yearSet.add(t.releaseYear);
    }

    return {
      availableGenres: Array.from(genreSet).sort((a, b) => a.localeCompare(b)),
      availableLanguages: Array.from(langSet).sort((a, b) => a.localeCompare(b)),
      availableYears: Array.from(yearSet).sort((a, b) => b - a),
    };
  }, [titles]);

  const hasActiveFilters =
    sourceFilter !== "FOUNDERS" ||
    statusFilter !== "RELEASED" ||
    windowFilter !== "ALL" ||
    typeFilter !== "ALL" ||
    tierFilter !== "ALL" ||
    genreFilter !== "ALL" ||
    languageFilter !== "ALL" ||
    yearFilter !== "ALL" ||
    query.trim().length > 0;

  const resetAll = () => {
    setSourceFilter("FOUNDERS");
    setStatusFilter("RELEASED");
    setWindowFilter("ALL");
    setTypeFilter("ALL");
    setTierFilter("ALL");
    setGenreFilter("ALL");
    setLanguageFilter("ALL");
    setYearFilter("ALL");
    setQuery("");
    setSortBy("release");
    setVisibleCount(INITIAL_VISIBLE_COUNT);
    if (!hasFullCatalog) {
      void ensureFullCatalog();
    }
  };

  const upcomingCount = useMemo(() => {
    if (!hasFullCatalog && typeof totalUpcomingCount === "number") {
      return totalUpcomingCount;
    }
    return titles.filter((t) => t.isUpcoming).length;
  }, [hasFullCatalog, totalUpcomingCount, titles]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const nowMs = Date.now();
    const maxFutureMs = nowMs + 7 * DAY_MS;
    const minWindowMs =
      windowFilter === "30d"
        ? nowMs - 30 * DAY_MS
        : windowFilter === "60d"
          ? nowMs - 60 * DAY_MS
          : null;

    let list = titles.filter((t) => {
      if (statusFilter === "RELEASED" && t.isUpcoming) return false;
      if (statusFilter === "UPCOMING" && !t.isUpcoming) return false;
      if (minWindowMs !== null && statusFilter !== "UPCOMING") {
        const ts = getReleaseTimestamp(t);
        if (t.isUpcoming || ts < minWindowMs || ts > maxFutureMs) return false;
      }
      if (typeFilter !== "ALL" && t.type !== typeFilter) return false;
      if (sourceFilter === "CRITICS" && t.criticScore === null) return false;
      if (statusFilter !== "UPCOMING" && tierFilter !== "ALL") {
        if (sourceFilter === "CRITICS") {
          if (t.isUpcoming || !t.criticVerdict || t.criticVerdict.tier !== tierFilter) {
            return false;
          }
        } else if (t.isUpcoming || t.foundersCutVerdict.tier !== tierFilter) {
          return false;
        }
      }
      if (
        genreFilter !== "ALL" &&
        !t.genres.some((g) => g.toLowerCase() === genreFilter.toLowerCase())
      ) {
        return false;
      }
      if (
        languageFilter !== "ALL" &&
        t.language.toLowerCase() !== languageFilter.toLowerCase()
      ) {
        return false;
      }
      if (yearFilter !== "ALL" && String(t.releaseYear) !== yearFilter) {
        return false;
      }
      if (q) {
        if (scoreTitleSearchMatch(t, q) <= 0) return false;
      }
      return true;
    });

    if (q) {
      list = [...list].sort(
        (a, b) =>
          scoreTitleSearchMatch(b, q) - scoreTitleSearchMatch(a, q) ||
          getReleaseTimestamp(b) - getReleaseTimestamp(a)
      );
    } else if (statusFilter === "UPCOMING") {
      list = [...list].sort(
        (a, b) =>
          getReleaseTimestamp(a) - getReleaseTimestamp(b) ||
          b.notifyCount - a.notifyCount
      );
    } else if (sortBy === "release") {
      list = [...list].sort(
        (a, b) =>
          getReleaseTimestamp(b) - getReleaseTimestamp(a) ||
          b.foundersCutScore - a.foundersCutScore
      );
    } else if (sortBy === "founders") {
      list = [...list].sort(
        (a, b) =>
          b.foundersCutScore - a.foundersCutScore ||
          getReleaseTimestamp(b) - getReleaseTimestamp(a)
      );
    } else if (sortBy === "critics") {
      list = [...list].sort(
        (a, b) =>
          (b.criticScore ?? -1) - (a.criticScore ?? -1) ||
          (b.criticReviewCount ?? 0) - (a.criticReviewCount ?? 0) ||
          getReleaseTimestamp(b) - getReleaseTimestamp(a)
      );
    } else if (sortBy === "room") {
      list = [...list].sort(
        (a, b) =>
          (b.roomScore ?? -1) - (a.roomScore ?? -1) ||
          b.foundersCutScore - a.foundersCutScore
      );
    }

    return list;
  }, [
    titles,
    sourceFilter,
    statusFilter,
    windowFilter,
    typeFilter,
    tierFilter,
    genreFilter,
    languageFilter,
    yearFilter,
    query,
    sortBy,
  ]);

  const closestFallback = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed || filtered.length > 0) return [] as PublicTitleDTO[];
    return findClosestTitleMatches(titles, trimmed, 10);
  }, [query, filtered.length, titles]);

  const visibleTitles = filtered.slice(0, visibleCount);
  const remainingCount = Math.max(0, filtered.length - visibleTitles.length);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-24 md:pt-32 pb-16 space-y-7">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
            Explore &amp; Filter
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Find your exact watch by Genre, Language, Year, Verdict, Cast, or
            Score.
          </p>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search title, actor, genre..."
            className="w-full rounded-xl border border-white/10 bg-[#121521] pl-10 pr-9 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Power Filter Bar */}
      <div className="rounded-2xl border border-white/10 bg-[#10131d] p-4 space-y-4">
        {/* Row 1: Release Status + Type + Watch Verdict */}
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "RELEASED", label: "Reviewed" },
              {
                id: "UPCOMING",
                label:
                  upcomingCount > 0
                    ? `Coming Soon (${upcomingCount})`
                    : "Coming Soon",
              },
              { id: "ALL", label: "All Status" },
            ] as const
          ).map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => {
                setStatusFilter(st.id);
                if (st.id === "UPCOMING") {
                  setTierFilter("ALL");
                  setWindowFilter("ALL");
                }
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                statusFilter === st.id
                  ? st.id === "UPCOMING"
                    ? "bg-amber-400 text-black"
                    : "bg-indigo-500 text-white"
                  : "bg-white/5 text-zinc-300 hover:bg-white/15"
              }`}
            >
              {st.label}
            </button>
          ))}

          {statusFilter !== "UPCOMING" && (
            <>
              <button
                type="button"
                onClick={() => {
                  const next = sourceFilter === "CRITICS" ? "FOUNDERS" : "CRITICS";
                  setSourceFilter(next);
                  setSortBy(next === "CRITICS" ? "critics" : "release");
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  sourceFilter === "CRITICS"
                    ? "bg-purple-500 text-white shadow-sm shadow-purple-500/40"
                    : "border border-purple-400/30 bg-purple-500/10 text-purple-200 hover:bg-purple-500/20"
                }`}
              >
                <Star className="h-3 w-3 fill-current" />
                Critics&apos; Choice{sourceFilter === "CRITICS" ? " ×" : ""}
              </button>

              <button
                type="button"
                onClick={() =>
                  setWindowFilter((prev) => (prev === "30d" ? "ALL" : "30d"))
                }
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  windowFilter === "30d"
                    ? "bg-emerald-500 text-black"
                    : "bg-white/5 text-zinc-300 hover:bg-white/15"
                }`}
              >
                Last 30 Days{windowFilter === "30d" ? " ×" : ""}
              </button>
              {windowFilter === "60d" && (
                <button
                  type="button"
                  onClick={() => setWindowFilter("ALL")}
                  className="rounded-full bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-black transition cursor-pointer"
                >
                  Last 60 Days ×
                </button>
              )}
            </>
          )}

          <span className="hidden sm:inline-block h-5 w-px bg-white/10 mx-1" />

          {[
            { id: "ALL", label: "All Titles" },
            { id: "MOVIE", label: "Movies" },
            { id: "TV_SERIES", label: "TV Series" },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setTypeFilter(btn.id)}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                typeFilter === btn.id
                  ? "bg-yellow-400 text-black"
                  : "bg-white/5 text-zinc-300 hover:bg-white/15"
              }`}
            >
              {btn.label}
            </button>
          ))}

          {statusFilter !== "UPCOMING" && (
            <>
              <span className="hidden sm:inline-block h-5 w-px bg-white/10 mx-1" />

              {TIER_FILTERS.map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => setTierFilter(tier.id)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    tierFilter === tier.id
                      ? sourceFilter === "CRITICS"
                        ? "bg-purple-500 text-white"
                        : "bg-white text-black"
                      : "bg-white/5 text-zinc-400 hover:bg-white/10 hover:text-zinc-200"
                  }`}
                >
                  {tier.label}
                </button>
              ))}
            </>
          )}
        </div>

        {/* Row 2: Genre + Language + Release Year + Sort */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-white/10">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1">
              Genre
            </label>
            <select
              value={genreFilter}
              onChange={(e) => setGenreFilter(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3 py-2 text-xs font-semibold text-zinc-200 focus:border-yellow-400 focus:outline-none"
            >
              <option value="ALL">All Genres</option>
              {availableGenres.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1">
              Original Language
            </label>
            <select
              value={languageFilter}
              onChange={(e) => setLanguageFilter(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3 py-2 text-xs font-semibold text-zinc-200 focus:border-yellow-400 focus:outline-none"
            >
              <option value="ALL">All Languages</option>
              {availableLanguages.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1">
              Release Year
            </label>
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3 py-2 text-xs font-semibold text-zinc-200 focus:border-yellow-400 focus:outline-none"
            >
              <option value="ALL">All Years</option>
              {availableYears.map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1 flex items-center gap-1">
              <SlidersHorizontal className="h-3 w-3" />
              Sort By
            </label>
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(
                  e.target.value as
                    | "release"
                    | "founders"
                    | "critics"
                    | "room"
                    | "added"
                )
              }
              className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3 py-2 text-xs font-semibold text-zinc-200 focus:border-yellow-400 focus:outline-none"
            >
              <option value="release">Newest Release</option>
              <option value="critics">Highest Approved Critics</option>
              <option value="founders">Highest Founder&apos;s Cut</option>
              <option value="room">Highest The Room</option>
              <option value="added">Recently Added</option>
            </select>
          </div>
        </div>

        {/* Live Match Count + Reset */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <span className="inline-flex items-center gap-2 text-zinc-400">
            {isLoadingFullCatalog ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-yellow-400" />
                Loading full catalog…
              </>
            ) : (
              <>
                Showing{" "}
                <strong className="text-white tabular-nums">
                  {filtered.length}
                </strong>{" "}
                of{" "}
                <strong className="text-zinc-300 tabular-nums">
                  {hasFullCatalog
                    ? titles.length
                    : (totalCatalogCount ?? titles.length)}
                </strong>{" "}
                titles
              </>
            )}
          </span>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAll}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-bold text-yellow-300 hover:bg-white/10 transition cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Reset All Filters
            </button>
          )}
        </div>
      </div>

      {/* Results Grid */}
      {filtered.length === 0 ? (
        <div className="space-y-6">
          <div className="rounded-2xl border border-white/10 bg-[#10131d] py-12 text-center px-4">
            <p className="text-lg font-bold text-white">
              {query.trim()
                ? `No exact matches for “${query.trim()}”`
                : "No matching titles found"}
            </p>
            <p className="text-sm text-zinc-400 mt-1">
              {closestFallback.length > 0
                ? "Here are the closest matches in our catalog — or clear filters to browse everything."
                : "Try clearing a filter or broadening your search."}
            </p>
            <button
              type="button"
              onClick={resetAll}
              className="mt-5 rounded-full bg-yellow-400 px-5 py-2 text-xs font-bold text-black hover:bg-yellow-300 transition cursor-pointer"
            >
              Reset All Filters
            </button>
          </div>

          {closestFallback.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-yellow-300">
                Closest Matches
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-5 items-stretch">
                {closestFallback.map((title) => (
                  <PosterCard
                    key={title.id}
                    title={title}
                    fluid
                    highlightSource={sourceFilter === "CRITICS" ? "critics" : "founders"}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-8">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-5 items-stretch">
            {visibleTitles.map((title) => (
              <PosterCard
                key={title.id}
                title={title}
                fluid
                highlightSource={sourceFilter === "CRITICS" ? "critics" : "founders"}
              />
            ))}
          </div>

          {remainingCount > 0 && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + 48)}
                className="rounded-full border border-white/15 bg-[#10131d] px-6 py-2.5 text-xs font-extrabold text-white hover:border-yellow-400/50 hover:text-yellow-300 transition cursor-pointer"
              >
                Load More ({remainingCount} remaining)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
