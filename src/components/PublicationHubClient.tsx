"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Search,
  Star,
  Users,
} from "lucide-react";
import { UserAvatar } from "./UserAvatar";
import { formatScore } from "@/lib/scoring";
import { withCriticReferralUtm } from "@/lib/critics";
import type { PublicationHubDTO } from "@/lib/publications";

type SortMode =
  | "release_newest"
  | "release_oldest"
  | "newest_reviewed"
  | "highest"
  | "lowest";

const PAGE_SIZE = 24;

function getReleaseTimestamp(releaseDate: string | null, releaseYear: number): number {
  if (releaseDate) {
    const ms = Date.parse(releaseDate);
    if (!Number.isNaN(ms)) return ms;
  }
  return Date.UTC(releaseYear, 0, 1);
}

export function PublicationHubClient({
  publication,
}: {
  publication: PublicationHubDTO;
}) {
  const [search, setSearch] = useState("");
  const [mediaTab, setMediaTab] = useState<"ALL" | "MOVIE" | "TV_SERIES">("ALL");
  const [selectedWriterId, setSelectedWriterId] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<SortMode>("release_newest");
  const [page, setPage] = useState(1);

  const filteredReviews = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matched = publication.reviews.filter((r) => {
      if (mediaTab !== "ALL" && r.title.type !== mediaTab) return false;
      if (selectedWriterId !== "ALL" && r.writer.id !== selectedWriterId) return false;
      if (q) {
        const hitTitle = r.title.title.toLowerCase().includes(q);
        const hitWriter = r.writer.name.toLowerCase().includes(q);
        const hitComment = (r.comment ?? "").toLowerCase().includes(q);
        if (!hitTitle && !hitWriter && !hitComment) return false;
      }
      return true;
    });

    const sorted = [...matched];
    sorted.sort((a, b) => {
      if (sortBy === "release_newest") {
        const diff =
          getReleaseTimestamp(b.title.releaseDate, b.title.releaseYear) -
          getReleaseTimestamp(a.title.releaseDate, a.title.releaseYear);
        return diff !== 0 ? diff : Date.parse(b.createdAt) - Date.parse(a.createdAt);
      }
      if (sortBy === "release_oldest") {
        const diff =
          getReleaseTimestamp(a.title.releaseDate, a.title.releaseYear) -
          getReleaseTimestamp(b.title.releaseDate, b.title.releaseYear);
        return diff !== 0 ? diff : Date.parse(a.createdAt) - Date.parse(b.createdAt);
      }
      if (sortBy === "newest_reviewed") {
        return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      }
      if (sortBy === "highest") {
        return b.score !== a.score
          ? b.score - a.score
          : Date.parse(b.createdAt) - Date.parse(a.createdAt);
      }
      return a.score !== b.score
        ? a.score - b.score
        : Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
    return sorted;
  }, [publication.reviews, search, mediaTab, selectedWriterId, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredReviews.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageReviews = filteredReviews.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const initials = publication.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-28 md:pt-32 pb-20 space-y-8">
      <div>
        <Link
          href="/critics"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-400 hover:text-yellow-300 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Approved Critics
        </Link>
      </div>

      {/* Publication Hero Header */}
      <header className="relative overflow-hidden rounded-3xl border border-purple-400/25 bg-gradient-to-br from-[#171329] via-[#101322] to-[#08090d] p-6 sm:p-9 shadow-2xl">
        <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-purple-500/15 blur-3xl" />

        <div className="relative flex flex-col sm:flex-row sm:items-start gap-6">
          {/* Logo or Editorial Monogram */}
          <div className="h-20 w-20 sm:h-24 sm:w-24 rounded-2xl border border-purple-400/35 bg-[#0b0d16] flex items-center justify-center overflow-hidden shrink-0 shadow-lg">
            {publication.logoUrl ? (
              <img
                src={publication.logoUrl}
                alt={publication.name}
                className="h-full w-full object-contain p-2"
              />
            ) : (
              <span className="text-2xl font-black tracking-tight text-purple-200">
                {initials || <Building2 className="h-8 w-8 text-purple-300" />}
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-400/35 bg-purple-500/15 px-3 py-1 text-[10px] font-extrabold uppercase tracking-widest text-purple-200">
                <Building2 className="h-3 w-3" />
                Approved Publication Hub
              </span>
              {publication.websiteUrl && (
                <a
                  href={withCriticReferralUtm(publication.websiteUrl)}
                  target="_blank"
                  rel="noopener"
                  className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/12 px-3 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/22 transition"
                >
                  <span>Visit Official Website</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>

            <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
              {publication.name}
            </h1>

            {publication.bio && (
              <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed max-w-2xl">
                {publication.bio}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-bold text-zinc-200">
                <Users className="h-3.5 w-3.5 text-purple-300" />
                <span className="tabular-nums">{publication.contributorCount}</span>{" "}
                {publication.contributorCount === 1 ? "Contributor" : "Contributors"}
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-bold text-zinc-200">
                <BookOpen className="h-3.5 w-3.5 text-yellow-400" />
                <span className="tabular-nums">
                  {publication.reviewCount.toLocaleString()}
                </span>{" "}
                {publication.reviewCount === 1 ? "Verdict" : "Verdicts"}
              </div>
              {publication.avgScore !== null && (
                <div className="inline-flex items-center gap-1.5 rounded-full border border-yellow-400/30 bg-yellow-400/10 px-3 py-1.5 text-xs font-bold text-yellow-200">
                  <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400" />
                  Avg{" "}
                  <span className="tabular-nums">
                    {formatScore(publication.avgScore)} / 5
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Linked Approved Contributors Roster */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="h-5 w-1 rounded-full bg-purple-400" />
            <h2 className="text-lg font-black text-white">
              Linked Contributors ({publication.contributors.length})
            </h2>
          </div>
          {selectedWriterId !== "ALL" && (
            <button
              type="button"
              onClick={() => {
                setSelectedWriterId("ALL");
                setPage(1);
              }}
              className="text-xs font-bold text-yellow-300 hover:underline cursor-pointer"
            >
              Show All Contributors
            </button>
          )}
        </div>

        {publication.contributors.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#10131d] p-6 text-xs text-zinc-400">
            No individual contributors linked yet. Approved Critics from{" "}
            <strong className="text-white">{publication.name}</strong> will appear
            here as soon as they join.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {publication.contributors.map((writer) => {
              const isSelected = selectedWriterId === writer.id;
              return (
                <div
                  key={writer.id}
                  className={`rounded-2xl border p-4 transition flex flex-col justify-between gap-3 ${
                    isSelected
                      ? "border-purple-400/70 bg-purple-500/15"
                      : "border-white/10 bg-[#10131d] hover:border-purple-400/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/member/${writer.id}`}
                      className="flex items-center gap-2.5 min-w-0 group"
                    >
                      <UserAvatar
                        name={writer.name}
                        avatarUrl={writer.avatarUrl}
                        sizeClass="h-10 w-10"
                        shapeClass="rounded-xl"
                        ringClass="ring-1 ring-purple-400/40"
                        gradientClass="bg-gradient-to-br from-purple-500 to-indigo-600"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-black text-white group-hover:text-yellow-300 transition truncate flex items-center gap-1">
                          <span className="truncate">{writer.name}</span>
                          <Star className="h-3 w-3 shrink-0 fill-purple-400 text-purple-300" />
                        </p>
                        <p className="text-[11px] text-zinc-400">
                          {writer.reviewCount}{" "}
                          {writer.reviewCount === 1 ? "verdict" : "verdicts"}
                          {writer.avgScore !== null
                            ? ` · Avg ${formatScore(writer.avgScore)}/5`
                            : ""}
                        </p>
                      </div>
                    </Link>
                  </div>

                  {writer.criticBio && (
                    <p className="text-[11px] text-zinc-400 line-clamp-2">
                      {writer.criticBio}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedWriterId(isSelected ? "ALL" : writer.id);
                        setPage(1);
                      }}
                      className={`font-bold transition cursor-pointer ${
                        isSelected
                          ? "text-purple-200"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      {isSelected ? "✓ Filtering Below" : "Filter Verdicts"}
                    </button>

                    <Link
                      href={`/member/${writer.id}`}
                      className="inline-flex items-center gap-1 font-extrabold text-yellow-300 hover:text-yellow-200 transition"
                    >
                      Critic Profile
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Unified Reviews Archive */}
      <section className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="h-5 w-1 rounded-full bg-yellow-400" />
            <h2 className="text-lg font-black text-white">
              Published Verdicts
            </h2>
            <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-xs font-bold text-zinc-200 tabular-nums">
              {filteredReviews.length.toLocaleString()}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Media Tabs */}
            <div className="inline-flex rounded-full border border-white/10 bg-[#10131d] p-0.5 text-[11px] font-bold">
              {(["ALL", "MOVIE", "TV_SERIES"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setMediaTab(tab);
                    setPage(1);
                  }}
                  className={`rounded-full px-3 py-1 transition cursor-pointer ${
                    mediaTab === tab
                      ? "bg-purple-500 text-white"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  {tab === "ALL" ? "All" : tab === "MOVIE" ? "Movies" : "TV"}
                </button>
              ))}
            </div>

            {/* Search */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search title or writer..."
                className="w-48 sm:w-56 rounded-full border border-white/10 bg-[#10131d] pl-8 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-purple-400/60 focus:outline-none"
              />
            </div>

            {/* Sort */}
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SortMode);
                setPage(1);
              }}
              aria-label="Sort publication verdicts"
              className="rounded-full border border-white/10 bg-[#10131d] px-3 py-1.5 text-xs font-semibold text-zinc-200 focus:border-purple-400/60 focus:outline-none cursor-pointer"
            >
              <option value="release_newest">Release Date (Newest)</option>
              <option value="release_oldest">Release Date (Oldest)</option>
              <option value="newest_reviewed">Newest Reviewed</option>
              <option value="highest">Highest Score</option>
              <option value="lowest">Lowest Score</option>
            </select>
          </div>
        </div>

        {pageReviews.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#10131d] py-12 text-center text-xs text-zinc-400">
            No verdicts match the current filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {pageReviews.map((rev) => (
              <article
                key={rev.id}
                className="rounded-2xl border border-white/10 bg-[#10131d] p-4 hover:border-purple-400/35 transition flex gap-3.5"
              >
                <Link
                  href={`/title/${rev.title.slug}`}
                  className="shrink-0"
                >
                  <img
                    src={rev.title.posterUrl}
                    alt={rev.title.title}
                    className="h-28 w-20 rounded-xl object-cover border border-white/10"
                  />
                </Link>

                <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          href={`/title/${rev.title.slug}`}
                          className="text-sm font-black text-white hover:text-yellow-300 transition line-clamp-1"
                        >
                          {rev.title.title}
                        </Link>
                        <p className="text-[11px] text-zinc-400">
                          {rev.title.type === "TV_SERIES" ? "TV" : "Movie"} ·{" "}
                          {rev.title.releaseYear}
                          {rev.seasonNumber > 0 ? ` · Season ${rev.seasonNumber}` : ""}
                          {rev.title.isUpcoming ? " · Coming Soon" : ""}
                        </p>
                      </div>

                      <span className="rounded-lg bg-purple-500/20 border border-purple-400/40 px-2 py-1 text-xs font-black text-purple-100 tabular-nums shrink-0">
                        ★ {formatScore(rev.score)}/5
                      </span>
                    </div>

                    {rev.comment && (
                      <p className="text-xs text-zinc-300 leading-relaxed line-clamp-2">
                        &ldquo;{rev.comment}&rdquo;
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-[11px]">
                    <Link
                      href={`/member/${rev.writer.id}`}
                      className="inline-flex items-center gap-1.5 text-zinc-300 hover:text-yellow-300 transition font-bold min-w-0"
                    >
                      <span className="truncate">By {rev.writer.name}</span>
                    </Link>

                    {rev.externalReviewUrl && (
                      <a
                        href={withCriticReferralUtm(rev.externalReviewUrl)}
                        target="_blank"
                        rel="noopener"
                        className="inline-flex items-center gap-1 font-bold text-purple-300 hover:text-purple-200 transition shrink-0"
                      >
                        <span>Read at {publication.name}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-3 pt-3">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-bold text-zinc-200 hover:border-purple-400/50 hover:text-white disabled:opacity-35 transition cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <span className="text-xs font-bold text-zinc-400 tabular-nums">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-bold text-zinc-200 hover:border-purple-400/50 hover:text-white disabled:opacity-35 transition cursor-pointer"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
