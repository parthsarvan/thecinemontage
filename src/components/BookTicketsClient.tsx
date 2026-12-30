"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Ticket,
  ExternalLink,
  Award,
  Star,
  Users,
  Search,
  MapPin,
  Sparkles,
  X,
  ArrowRight,
  Clock,
  Calendar,
} from "lucide-react";
import type { PublicTitleDTO } from "@/lib/serializers";
import { isMovieInTheatersForRegion } from "@/lib/feed";
import { formatScore } from "@/lib/scoring";
import {
  TICKET_REGION_OPTIONS,
  buildTicketLinks,
  resolveClientTicketRegion,
  saveTicketRegion,
  type TicketRegionCode,
} from "@/lib/ticketLinks";

interface BookTicketsClientProps {
  movies: PublicTitleDTO[];
  initialRegion?: TicketRegionCode | null;
}

type VerdictBandKey = "all" | "premium" | "theater" | "flex" | "home" | "skip";

const VERDICT_GROUPS: Array<{
  key: Exclude<VerdictBandKey, "all">;
  title: string;
  subtitle: string;
  badgeText: string;
  accentBorder: string;
  badgeClass: string;
  match: (score: number) => boolean;
}> = [
  {
    key: "premium",
    title: "IMAX, Dolby & 4DX Must-Watches (4.0+)",
    subtitle: "Go All Out — IMAX, Dolby, 3D or 4DX Only",
    badgeText: "IMAX / Dolby",
    accentBorder: "border-emerald-500/35",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-400/35",
    match: (s) => s >= 4,
  },
  {
    key: "theater",
    title: "Big Screen Picks (3.5+)",
    subtitle: "Grab Your Popcorn — Built for the Big Screen",
    badgeText: "Big Screen",
    accentBorder: "border-lime-400/35",
    badgeClass: "bg-lime-400/15 text-lime-300 border-lime-400/35",
    match: (s) => s >= 3.5 && s < 4,
  },
  {
    key: "flex",
    title: "Theater or Couch (3.0+)",
    subtitle: "Theater or Couch — Works Great Either Way",
    badgeText: "Theater / Home",
    accentBorder: "border-yellow-400/35",
    badgeClass: "bg-yellow-400/15 text-yellow-300 border-yellow-400/35",
    match: (s) => s >= 3 && s < 3.5,
  },
  {
    key: "home",
    title: "Skip the Ticket — Couch Watch (2.0+)",
    subtitle: "Skip the Ticket — Save It for Couch Night",
    badgeText: "Couch Watch",
    accentBorder: "border-orange-400/35",
    badgeClass: "bg-orange-400/15 text-orange-300 border-orange-400/35",
    match: (s) => s >= 2 && s < 3,
  },
  {
    key: "skip",
    title: "Hard Pass (Below 2.0)",
    subtitle: "Hard Pass — Protect Your Two Hours",
    badgeText: "Hard Pass",
    accentBorder: "border-rose-500/35",
    badgeClass: "bg-rose-500/15 text-rose-300 border-rose-400/35",
    match: (s) => s < 2,
  },
];

function formatShortDate(iso: string | null, year: number): string {
  if (!iso) return String(year);
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return String(year);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function BookTicketsClient({
  movies,
  initialRegion = null,
}: BookTicketsClientProps) {
  const [region, setRegion] = useState<TicketRegionCode>(
    initialRegion ?? "GLOBAL"
  );
  const [selectedLang, setSelectedLang] = useState<string>("ALL");
  const [selectedBand, setSelectedBand] = useState<VerdictBandKey>("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    setRegion(resolveClientTicketRegion(initialRegion));
  }, [initialRegion]);

  const handleRegionChange = (next: TicketRegionCode) => {
    setRegion(next);
    saveTicketRegion(next);
  };

  // Strictly filter by selected market (`US` / `IN` / `GB`) using regional freshness windows
  // (60 days for wide domestic releases, 14 days for limited non-English diaspora runs in US/UK).
  const regionMovies = useMemo(() => {
    if (region === "GLOBAL") return movies;
    const matched = movies.filter((m) =>
      isMovieInTheatersForRegion(m, region)
    );
    return matched.length > 0 ? matched : movies;
  }, [movies, region]);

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

  const languages = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of regionMovies) {
      counts.set(m.language, (counts.get(m.language) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([lang]) => lang);
  }, [regionMovies]);

  const filteredMovies = useMemo(() => {
    const q = query.trim().toLowerCase();
    return regionMovies.filter((m) => {
      if (selectedLang !== "ALL" && m.language !== selectedLang) return false;
      if (selectedBand !== "all") {
        const group = VERDICT_GROUPS.find((g) => g.key === selectedBand);
        if (group && !group.match(m.foundersCutScore)) return false;
      }
      if (q) {
        const hay = `${m.title} ${m.language} ${m.genres.join(" ")} ${m.castMembers.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [regionMovies, selectedLang, selectedBand, query]);

  const groupedSections = useMemo(() => {
    return VERDICT_GROUPS.map((group) => ({
      ...group,
      items: filteredMovies
        .filter((m) => group.match(m.foundersCutScore))
        .sort((a, b) => {
          if (Math.abs(b.foundersCutScore - a.foundersCutScore) > 1e-6) {
            return b.foundersCutScore - a.foundersCutScore;
          }
          const da = a.releaseDate ? Date.parse(`${a.releaseDate}T00:00:00Z`) : 0;
          const db = b.releaseDate ? Date.parse(`${b.releaseDate}T00:00:00Z`) : 0;
          return db - da;
        }),
    })).filter((section) => section.items.length > 0);
  }, [filteredMovies]);

  const activeRegionMeta =
    TICKET_REGION_OPTIONS.find((r) => r.code === region) ??
    TICKET_REGION_OPTIONS[0];

  const worthTicketCount = useMemo(
    () => regionMovies.filter((m) => m.foundersCutScore >= 3.5).length,
    [regionMovies]
  );

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-20 sm:pt-24 md:pt-28 pb-16 space-y-8 sm:space-y-10">
      {/* 1. Cinematic Hero Header */}
      <section className="relative overflow-hidden rounded-3xl border border-emerald-400/25 bg-gradient-to-br from-[#161a2c] via-[#101320] to-[#08090d] p-6 sm:p-10 shadow-2xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-emerald-300">
            <Ticket className="h-3.5 w-3.5" />
            Now Playing in {activeRegionMeta.label} · {regionMovies.length}{" "}
            {regionMovies.length === 1 ? "Movie" : "Movies"}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {worthTicketCount > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-yellow-400/30 bg-yellow-400/10 px-3 py-1 text-[11px] font-bold text-yellow-300">
                <Sparkles className="h-3 w-3" />
                {worthTicketCount} Big-Screen Worthy (3.5+)
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-bold text-zinc-200">
              100% Independent · $0 Ticket Commission
            </span>
          </div>
        </div>

        <div className="max-w-3xl space-y-2.5">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white leading-[1.08]">
            Movies in Theaters.{" "}
            <span className="text-yellow-400">Book Smarter.</span>
          </h1>
          <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
            Every movie playing in cinemas right now — ranked by whether it
            deserves <strong className="text-emerald-300">IMAX / Dolby</strong>,
            a <strong className="text-lime-300">regular theater</strong>, or{" "}
            <strong className="text-orange-300">waiting for OTT</strong> — with
            quick links to local showtimes and popular theaters.
          </p>
        </div>

        {/* Region Selector + Search Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-400 mr-1">
              <MapPin className="h-3.5 w-3.5 text-yellow-400" />
              Ticketing Region:
            </span>
            {TICKET_REGION_OPTIONS.map((opt) => {
              const active = region === opt.code;
              const count = regionCounts[opt.code];
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => handleRegionChange(opt.code)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                    active
                      ? "bg-yellow-400 text-black shadow-md shadow-yellow-400/20"
                      : "border border-white/15 bg-white/5 text-zinc-300 hover:border-yellow-400/40 hover:text-white"
                  }`}
                >
                  {opt.label}
                  {count > 0 ? ` (${count})` : ""}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter theater movies..."
              className="w-full rounded-full border border-white/15 bg-white/5 pl-10 pr-9 py-2 text-xs sm:text-sm text-white placeholder-zinc-400 focus:border-yellow-400/60 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 2. Filter Chips (Verdict Tier + Language) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedBand("all")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
              selectedBand === "all"
                ? "bg-white text-black"
                : "border border-white/12 bg-white/[0.04] text-zinc-300 hover:border-white/30 hover:text-white"
            }`}
          >
            All Verdicts ({regionMovies.length})
          </button>
          {VERDICT_GROUPS.map((g) => {
            const count = regionMovies.filter((m) => g.match(m.foundersCutScore)).length;
            if (count === 0) return null;
            const active = selectedBand === g.key;
            return (
              <button
                key={g.key}
                type="button"
                onClick={() => setSelectedBand(active ? "all" : g.key)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                  active
                    ? "border-yellow-400 bg-yellow-400 text-black"
                    : `${g.badgeClass} hover:opacity-90`
                }`}
              >
                {g.badgeText} ({count})
              </button>
            );
          })}
        </div>

        {languages.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedLang("ALL")}
              className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition cursor-pointer ${
                selectedLang === "ALL"
                  ? "bg-yellow-400/20 text-yellow-300 border border-yellow-400/40"
                  : "border border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white"
              }`}
            >
              All Languages
            </button>
            {languages.map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() =>
                  setSelectedLang(selectedLang === lang ? "ALL" : lang)
                }
                className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition cursor-pointer ${
                  selectedLang === lang
                    ? "bg-yellow-400/20 text-yellow-300 border border-yellow-400/40"
                    : "border border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white"
                }`}
              >
                {lang}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* 3. Verdict-Grouped Movie Ticket Cards */}
      {groupedSections.length === 0 ? (
        <div className="rounded-3xl border border-white/10 bg-[#10131d] p-10 text-center space-y-3">
          <Ticket className="h-9 w-9 text-zinc-500 mx-auto" />
          <h2 className="text-lg font-extrabold text-white">
            No matching theater movies right now
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-md mx-auto">
            Try clearing your language, region, or search filter to see all
            active cinema releases.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedBand("all");
              setSelectedLang("ALL");
              setQuery("");
            }}
            className="rounded-full bg-yellow-400 px-5 py-2 text-xs font-black text-black hover:bg-yellow-300 transition cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="space-y-12">
          {groupedSections.map((section) => (
            <section key={section.key} className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${section.badgeClass}`}
                    >
                      {section.badgeText}
                    </span>
                    <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                      {section.title}
                    </h2>
                  </div>
                  <p className="text-xs sm:text-sm text-zinc-400 mt-1">
                    {section.subtitle}
                  </p>
                </div>
                <span className="text-xs font-bold text-zinc-500 tabular-nums shrink-0">
                  {section.items.length}{" "}
                  {section.items.length === 1 ? "movie" : "movies"}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {section.items.map((movie) => {
                  const links = buildTicketLinks(
                    movie.title,
                    movie.releaseYear,
                    region
                  );
                  const primaryLink = links[0];
                  const secondaryLinks = links.slice(1);

                  return (
                    <article
                      key={movie.id}
                      className={`group flex flex-col sm:flex-row gap-4 rounded-2xl border ${section.accentBorder} bg-[#10131d] p-4 shadow-lg hover:border-yellow-400/50 transition`}
                    >
                      {/* Poster */}
                      <Link
                        href={`/title/${movie.slug}`}
                        className="relative shrink-0 w-28 sm:w-32 aspect-[2/3] overflow-hidden rounded-xl border border-white/10 bg-zinc-900 self-start"
                      >
                        <img
                          src={movie.posterUrl}
                          alt={movie.title}
                          className="h-full w-full object-cover group-hover:scale-105 transition duration-300"
                          loading="lazy"
                        />
                      </Link>

                      {/* Details + Scores + Ticket Buttons */}
                      <div className="flex flex-1 flex-col justify-between min-w-0 space-y-3">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-zinc-400">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3 text-yellow-400/80" />
                              {formatShortDate(
                                movie.releaseDate,
                                movie.releaseYear
                              )}
                            </span>
                            <span>•</span>
                            <span>{movie.language}</span>
                            {movie.runtime && (
                              <>
                                <span>•</span>
                                <span className="inline-flex items-center gap-0.5">
                                  <Clock className="h-3 w-3" />
                                  {movie.runtime}
                                </span>
                              </>
                            )}
                            {movie.certification && (
                              <span className="rounded border border-white/15 bg-white/5 px-1.5 py-0.2 text-[10px] font-bold text-zinc-200">
                                {movie.certification}
                              </span>
                            )}
                          </div>

                          <Link
                            href={`/title/${movie.slug}`}
                            className="block text-base sm:text-lg font-black text-white group-hover:text-yellow-300 transition leading-snug line-clamp-2"
                          >
                            {movie.title}
                          </Link>

                          {/* Active Score Pills */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              title="The Founder's Cut"
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-black tabular-nums ${movie.foundersCutVerdict.scoreBgClass}`}
                            >
                              <Award className="h-3 w-3" />
                              {formatScore(movie.foundersCutScore)}/5
                            </span>

                            {movie.criticScore !== null && movie.criticVerdict && (
                              <span
                                title={`Approved Critics (${movie.criticReviewCount})`}
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold tabular-nums ${movie.criticVerdict.badgeClass}`}
                              >
                                <Star className="h-3 w-3 fill-current" />
                                Critics {formatScore(movie.criticScore)}
                                {movie.criticReviewCount > 0 &&
                                  ` (${movie.criticReviewCount})`}
                              </span>
                            )}

                            {movie.roomScore !== null && movie.roomVerdict && (
                              <span
                                title={`The Room (${movie.roomReviewCount})`}
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold tabular-nums ${movie.roomVerdict.badgeClass}`}
                              >
                                <Users className="h-3 w-3" />
                                Room {formatScore(movie.roomScore)}
                                {movie.roomReviewCount > 0 &&
                                  ` (${movie.roomReviewCount})`}
                              </span>
                            )}
                          </div>

                          {/* Watch Call Message */}
                          <p
                            className={`text-xs font-bold leading-snug ${movie.foundersCutVerdict.accentText}`}
                          >
                            {movie.foundersCutVerdict.message}
                          </p>
                        </div>

                        {/* Ticket Action Row */}
                        <div className="space-y-2 pt-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {primaryLink && (
                              <a
                                href={primaryLink.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-full bg-yellow-400 px-4 py-2 text-xs font-black text-black hover:bg-yellow-300 transition shadow-md shadow-yellow-400/15"
                              >
                                <Ticket className="h-3.5 w-3.5" />
                                {primaryLink.label}
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}

                            <Link
                              href={`/title/${movie.slug}`}
                              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-bold text-white hover:border-yellow-400/45 hover:text-yellow-300 transition"
                            >
                              Read Verdict
                              <ArrowRight className="h-3 w-3" />
                            </Link>
                          </div>

                          {secondaryLinks.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="text-zinc-500 font-semibold">
                                Book directly:
                              </span>
                              {secondaryLinks.map((partner) => (
                                <a
                                  key={partner.id}
                                  href={partner.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-0.5 font-semibold text-zinc-300 hover:border-yellow-400/40 hover:text-yellow-200 transition"
                                >
                                  {partner.shortLabel}
                                  <ExternalLink className="h-2.5 w-2.5 opacity-75" />
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* 4. Clean Transparency Footer */}
      <section className="rounded-2xl border border-white/10 bg-[#0b0e17] px-5 py-4 text-xs text-zinc-400 leading-relaxed flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p>
          <strong className="text-zinc-200">
            100% Independent · $0 Commission:
          </strong>{" "}
          theCineMontage is not affiliated or partnered with any cinema chain or
          ticketing site and earns $0 in box-office commissions. Links to local
          showtimes and popular theaters (including Fandango, Atom, AMC, Regal,
          Cinemark, BookMyShow, District, PVR INOX, ODEON, Vue, and Cineworld)
          are provided strictly for convenience — availability varies by city
          and independent cinemas. Active theatrical listings are synced daily
          via TMDB.
        </p>
        <Link
          href="/explore?status=upcoming&type=MOVIE"
          className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-yellow-400/35 bg-yellow-400/10 px-4 py-2 text-xs font-bold text-yellow-300 hover:bg-yellow-400/20 transition whitespace-nowrap"
        >
          Coming Soon to Theaters →
        </Link>
      </section>
    </div>
  );
}
