"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Sparkles, Shuffle, Tv, Loader2, Film } from "lucide-react";
import type { PublicTitleDTO } from "@/lib/serializers";
import { PosterCard } from "./PosterCard";

const PLATFORMS = [
  { id: "all", label: "Any Platform" },
  { id: "theater", label: "In Theaters" },
  { id: "netflix", label: "Netflix" },
  { id: "prime", label: "Prime Video" },
  { id: "apple", label: "Apple TV+" },
  { id: "disney", label: "Disney+ / Hotstar" },
  { id: "max", label: "Max" },
];

const LANGUAGES = [
  { id: "all", label: "All Cinema" },
  { id: "english", label: "Hollywood" },
  { id: "hindi", label: "Bollywood" },
  { id: "south", label: "South Indian" },
  { id: "asian", label: "Korean / Japanese" },
];

const GENRES = [
  { id: "all", label: "Any Mood" },
  { id: "action", label: "Action" },
  { id: "thriller", label: "Thriller" },
  { id: "drama", label: "Drama" },
  { id: "comedy", label: "Comedy" },
  { id: "sci-fi", label: "Sci-Fi" },
  { id: "horror", label: "Horror" },
];

const MIN_SCORES = [
  { id: "3", label: "3.0+ Worth Watching" },
  { id: "3.5", label: "3.5+ Big Screen" },
  { id: "4", label: "4.0+ Must-Watch" },
];

export function TonightsPickWidget({
  defaultType = "ALL",
  initialPicks,
  initialTotalMatches,
}: {
  defaultType?: "ALL" | "MOVIE" | "TV_SERIES";
  initialPicks?: PublicTitleDTO[];
  initialTotalMatches?: number;
}) {
  const hasServerInitial = Boolean(initialPicks && initialPicks.length > 0);
  const [platform, setPlatform] = useState("all");
  const [mediaType, setMediaType] = useState<"ALL" | "MOVIE" | "TV_SERIES">(
    defaultType
  );
  const [lang, setLang] = useState("all");
  const [genre, setGenre] = useState("all");
  const [minScore, setMinScore] = useState("3.5");

  const [allPicks, setAllPicks] = useState<PublicTitleDTO[]>(
    initialPicks ?? []
  );
  const [totalMatches, setTotalMatches] = useState(
    initialTotalMatches ?? initialPicks?.length ?? 0
  );
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(!hasServerInitial);
  const skipInitialFetchRef = useRef(hasServerInitial);

  const fetchPicks = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        platform,
        type: mediaType,
        lang,
        genre,
        minScore,
      });
      const res = await fetch(`/api/picks?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setAllPicks(data.picks ?? []);
        setTotalMatches(Number(data.totalMatches ?? 0));
        setOffset(0);
      }
    } finally {
      setLoading(false);
    }
  }, [platform, mediaType, lang, genre, minScore]);

  useEffect(() => {
    if (skipInitialFetchRef.current) {
      skipInitialFetchRef.current = false;
      return;
    }
    fetchPicks();
  }, [fetchPicks]);

  const handleShuffle = () => {
    if (allPicks.length <= 4) return;
    setOffset((prev) => (prev + 4) % allPicks.length);
  };

  const visiblePicks: PublicTitleDTO[] = [];
  for (let i = 0; i < Math.min(4, allPicks.length); i++) {
    visiblePicks.push(allPicks[(offset + i) % allPicks.length]);
  }

  return (
    <section
      id="tonights-pick"
      className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 scroll-mt-24"
    >
      <div className="relative overflow-hidden rounded-3xl border border-yellow-400/20 bg-gradient-to-br from-[#141827] via-[#0e111b] to-[#0a0c14] p-5 sm:p-7 shadow-2xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-yellow-400/35 bg-yellow-400/10 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-yellow-300">
              <Sparkles className="h-3 w-3" />
              Tonight&apos;s Pick — 10-Second Finder
            </span>
            <h2 className="mt-2 text-xl sm:text-2xl font-black tracking-tight text-white">
              What Should You Watch Tonight?
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
              Pick your platform, mood, and minimum verdict — instant curated
              answers with zero ads.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center">
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold text-zinc-300 tabular-nums">
              {loading ? "Finding…" : `${totalMatches} matches`}
            </span>
            <button
              type="button"
              disabled={allPicks.length <= 4 || loading}
              onClick={handleShuffle}
              className="inline-flex items-center gap-1.5 rounded-full bg-yellow-400 px-4 py-2 text-xs font-black text-black hover:bg-yellow-300 disabled:opacity-45 transition cursor-pointer shadow-md shadow-yellow-400/15"
            >
              <Shuffle className="h-3.5 w-3.5" />
              Shuffle Picks
            </button>
          </div>
        </div>

        {/* Compact Filter Strips */}
        <div className="space-y-2.5 border-y border-white/10 py-4">
          {/* Row 1: Platform + Type */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-zinc-500 mr-1">
              <Tv className="h-3 w-3 text-yellow-400" />
              Watch On:
            </span>
            {PLATFORMS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPlatform(p.id)}
                className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                  platform === p.id
                    ? "bg-yellow-400 text-black"
                    : "border border-white/10 bg-white/[0.04] text-zinc-300 hover:border-yellow-400/40 hover:text-white"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Row 2: Cinema & Format & Min Verdict */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-full border border-white/10 bg-[#080a10] p-0.5 mr-1">
              {[
                { id: "ALL" as const, label: "All" },
                { id: "MOVIE" as const, label: "Movies" },
                { id: "TV_SERIES" as const, label: "Series" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMediaType(t.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                    mediaType === t.id
                      ? "bg-white text-black"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {LANGUAGES.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setLang(l.id)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  lang === l.id
                    ? "bg-indigo-500 text-white"
                    : "border border-white/10 bg-white/[0.03] text-zinc-300 hover:text-white"
                }`}
              >
                {l.label}
              </button>
            ))}

            <div className="hidden sm:block h-4 w-px bg-white/10 mx-1" />

            {MIN_SCORES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setMinScore(s.id)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  minScore === s.id
                    ? "bg-emerald-500 text-black"
                    : "border border-white/10 bg-white/[0.03] text-zinc-300 hover:text-white"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {/* Row 3: Mood / Genre */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-zinc-500 mr-1">
              <Film className="h-3 w-3 text-indigo-400" />
              Mood:
            </span>
            {GENRES.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGenre(g.id)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                  genre === g.id
                    ? "border border-yellow-400/60 bg-yellow-400/15 text-yellow-200"
                    : "border border-white/8 bg-white/[0.02] text-zinc-400 hover:text-white"
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>

        {/* Instant Pick Results */}
        {loading ? (
          <div className="flex items-center justify-center py-12 text-zinc-400 gap-2 text-sm">
            <Loader2 className="h-5 w-5 animate-spin text-yellow-400" />
            Picking tonight&apos;s best watches…
          </div>
        ) : visiblePicks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-[#090b12]/70 py-10 px-4 text-center space-y-2">
            <p className="text-sm font-bold text-white">
              No titles match that exact combo yet
            </p>
            <p className="text-xs text-zinc-400">
              Try loosening the platform or minimum score filter to see more
              picks.
            </p>
            <button
              type="button"
              onClick={() => {
                setPlatform("all");
                setLang("all");
                setGenre("all");
                setMinScore("3");
              }}
              className="mt-2 rounded-full border border-yellow-400/40 bg-yellow-400/10 px-4 py-1.5 text-xs font-bold text-yellow-300 hover:bg-yellow-400/20 transition cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {visiblePicks.map((item) => (
              <PosterCard key={item.id} title={item} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
