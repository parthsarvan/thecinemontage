"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Award,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  Plus,
  Sparkles,
  Star,
  Tv,
  Users,
  X,
  XCircle,
} from "lucide-react";
import type { SeasonGuideDTO } from "@/lib/serializers";
import { formatScore, getVerdict } from "@/lib/scoring";
import { parseEditorialReview } from "./FoundersCutReviewCard";

function isUpcomingDate(airDate: string | null): boolean {
  if (!airDate || !/^\d{4}-\d{2}-\d{2}$/.test(airDate)) return true;
  const todayIso = new Date().toISOString().slice(0, 10);
  return airDate > todayIso;
}

function isBrandNewDate(airDate: string | null): boolean {
  if (!airDate || !/^\d{4}-\d{2}-\d{2}$/.test(airDate)) return false;
  if (isUpcomingDate(airDate)) return false;
  const minDate = new Date();
  minDate.setUTCDate(minDate.getUTCDate() - 21);
  return airDate >= minDate.toISOString().slice(0, 10);
}

function formatMonthYear(iso: string | null): string | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatFullDate(iso: string | null): string | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

interface SeasonsGuideSectionProps {
  seriesTitle: string;
  seriesPosterUrl: string;
  networkOrStudio: string | null;
  seasons: SeasonGuideDTO[];
  onRateSeason?: (seasonNumber: number) => void;
  isCriticUser?: boolean;
}

export function SeasonsGuideSection({
  seriesTitle,
  seriesPosterUrl,
  networkOrStudio,
  seasons,
  onRateSeason,
  isCriticUser = false,
}: SeasonsGuideSectionProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const activeSeason = activeIndex !== null ? seasons[activeIndex] ?? null : null;

  useEffect(() => {
    if (activeIndex === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveIndex(null);
      } else if (e.key === "ArrowLeft") {
        setActiveIndex((prev) =>
          prev !== null && prev > 0 ? prev - 1 : prev
        );
      } else if (e.key === "ArrowRight") {
        setActiveIndex((prev) =>
          prev !== null && prev < seasons.length - 1 ? prev + 1 : prev
        );
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [activeIndex, seasons.length]);

  if (!seasons || seasons.length === 0) return null;

  const activeUpcoming = activeSeason ? isUpcomingDate(activeSeason.airDate) : false;

  const activeVerdict =
    activeSeason &&
    !activeUpcoming &&
    activeSeason.score !== null &&
    activeSeason.score > 0
      ? getVerdict(activeSeason.score, "TV_SERIES")
      : null;

  const activeCriticVerdict =
    activeSeason &&
    activeSeason.criticScore !== null &&
    activeSeason.criticScore > 0
      ? getVerdict(activeSeason.criticScore, "TV_SERIES")
      : null;

  const activeRoomVerdict =
    activeSeason &&
    !activeUpcoming &&
    activeSeason.roomScore !== null &&
    activeSeason.roomScore > 0
      ? getVerdict(activeSeason.roomScore, "TV_SERIES")
      : null;

  const parsedReview =
    activeSeason &&
    !activeUpcoming &&
    activeSeason.review &&
    activeSeason.review.trim().length > 0
      ? parseEditorialReview(activeSeason.review)
      : null;

  const cleanedFinalCallRaw = parsedReview?.finalCall
    ? parsedReview.finalCall
        .replace(/^\d+(?:\.\d+)?\s*\/\s*5\s*[—–\-:]\s*/i, "")
        .trim()
    : null;

  const KNOWN_TV_TAGLINES = new Set([
    "Drop Everything — Binge in 4K on Your Biggest TV",
    "Clear Your Schedule — Big-Screen Binge Worthy",
    "Easy Weekend Watch — TV or Tablet Ready",
    "Watch Only If You're Out of Shows",
    "Leave It on the Shelf — Total Skip",
  ]);
  const cleanedFinalCall =
    activeVerdict &&
    cleanedFinalCallRaw &&
    KNOWN_TV_TAGLINES.has(cleanedFinalCallRaw)
      ? activeVerdict.message
      : cleanedFinalCallRaw;

  return (
    <>
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="h-5 w-1 rounded-full bg-yellow-400" />
            <h2 className="text-xl font-black tracking-tight text-white flex items-center gap-2">
              <Layers className="h-5 w-5 text-yellow-400" />
              Seasons &amp; Episode Guide
            </h2>
            <span className="rounded-full bg-white/8 px-2.5 py-0.5 text-xs font-bold text-zinc-300 tabular-nums">
              {seasons.length} {seasons.length === 1 ? "Season" : "Seasons"}
            </span>
            {seasons.length > 1 && (
              <span className="hidden sm:inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[11px] font-semibold text-zinc-400">
                Season-by-season verdicts
              </span>
            )}
          </div>
          {networkOrStudio && (
            <span className="text-xs font-semibold text-zinc-400">
              Original Network: {networkOrStudio}
            </span>
          )}
        </div>

        <div className="no-scrollbar flex gap-3.5 overflow-x-auto snap-x snap-mandatory pb-2">
          {seasons.map((season, index) => {
            const upcoming = isUpcomingDate(season.airDate);
            const brandNew = isBrandNewDate(season.airDate);
            const hasScore = !upcoming && season.score !== null && season.score > 0;
            const verdict = hasScore
              ? getVerdict(season.score!, "TV_SERIES")
              : null;
            const hasCriticScore =
              !upcoming &&
              season.criticScore !== null &&
              season.criticScore > 0;
            const criticVerdict = hasCriticScore
              ? getVerdict(season.criticScore!, "TV_SERIES")
              : null;
            const hasRoomScore =
              !upcoming && season.roomScore !== null && season.roomScore > 0;
            const roomVerdict = hasRoomScore
              ? getVerdict(season.roomScore!, "TV_SERIES")
              : null;
            const monthYear = formatMonthYear(season.airDate);
            const hasReview =
              !upcoming &&
              Boolean(season.review && season.review.trim().length > 0);

            return (
              <button
                key={season.seasonNumber}
                type="button"
                onClick={() => setActiveIndex(index)}
                className="group w-[172px] sm:w-[186px] shrink-0 snap-start overflow-hidden rounded-2xl border border-white/10 bg-[#10131d] hover:border-yellow-400/50 transition text-left shadow-md cursor-pointer flex flex-col"
              >
                <div className="relative aspect-[2/3] w-full overflow-hidden bg-[#171b29] flex items-center justify-center">
                  {season.posterUrl || seriesPosterUrl ? (
                    <img
                      src={season.posterUrl || seriesPosterUrl}
                      alt={`${seriesTitle} — ${season.name}`}
                      className="h-full w-full object-cover group-hover:scale-105 transition duration-300"
                      loading="lazy"
                    />
                  ) : (
                    <Tv className="h-7 w-7 text-zinc-500" />
                  )}

                  {/* Top-Right Status Pill (Coming Soon / New) — 3 Scores live cleanly below! */}
                  {upcoming ? (
                    <span
                      data-keep-dark="true"
                      className="absolute top-2.5 right-2.5 rounded-lg border border-amber-400/50 bg-black/80 px-2 py-0.5 text-[10px] font-extrabold text-amber-300 backdrop-blur-sm"
                    >
                      Coming Soon
                    </span>
                  ) : brandNew ? (
                    <span
                      data-keep-dark="true"
                      className="absolute top-2.5 right-2.5 rounded-lg border border-yellow-400/50 bg-black/80 px-2 py-0.5 text-[10px] font-extrabold text-yellow-300 backdrop-blur-sm"
                    >
                      New
                    </span>
                  ) : null}
                </div>

                <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                  <div className="space-y-1">
                    <p className="text-xs font-extrabold text-white group-hover:text-yellow-300 transition line-clamp-1">
                      {season.name}
                    </p>
                    <div className="flex flex-wrap items-center gap-1 text-[11px] text-zinc-400">
                      {season.episodeCount && (
                        <span className="font-semibold text-yellow-300">
                          {season.episodeCount}{" "}
                          {season.episodeCount === 1 ? "ep" : "eps"}
                        </span>
                      )}
                      {monthYear && (
                        <span>
                          {season.episodeCount ? "· " : ""}
                          {monthYear}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Three Perspectives Mini Score Strip (Founder · Critics · Room) */}
                  {!upcoming && (
                    <div className="grid grid-cols-3 gap-1">
                      <span
                        title={`Founder's Cut: ${hasScore ? `${formatScore(season.score!)}/5` : "Pending"}`}
                        className={`inline-flex items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-black tabular-nums ${
                          hasScore && verdict
                            ? verdict.scoreBgClass
                            : "border border-white/10 bg-white/[0.04] text-zinc-400"
                        }`}
                      >
                        <Award className="h-2.5 w-2.5 shrink-0" />
                        <span>{hasScore ? formatScore(season.score!) : "—"}</span>
                      </span>

                      <span
                        title={`Approved Critics: ${hasCriticScore ? `${formatScore(season.criticScore!)}/5 (${season.criticReviewCount})` : "No critic reviews yet"}`}
                        className={`inline-flex items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-black tabular-nums ${
                          hasCriticScore && criticVerdict
                            ? criticVerdict.scoreBgClass
                            : "border border-purple-400/20 bg-purple-500/10 text-purple-300/80"
                        }`}
                      >
                        <Star className="h-2.5 w-2.5 shrink-0 fill-current" />
                        <span>
                          {hasCriticScore ? formatScore(season.criticScore!) : "—"}
                        </span>
                      </span>

                      <span
                        title={`The Room: ${hasRoomScore ? `${formatScore(season.roomScore!)}/5 (${season.roomReviewCount})` : "No audience reviews yet"}`}
                        className={`inline-flex items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-black tabular-nums ${
                          hasRoomScore && roomVerdict
                            ? roomVerdict.scoreBgClass
                            : "border border-white/10 bg-white/[0.04] text-zinc-400"
                        }`}
                      >
                        <Users className="h-2.5 w-2.5 shrink-0" />
                        <span>
                          {hasRoomScore ? formatScore(season.roomScore!) : "—"}
                        </span>
                      </span>
                    </div>
                  )}

                  {/* Minimal Action Pill */}
                  <div className="pt-0.5">
                    {hasReview ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-yellow-400/35 bg-yellow-400/10 px-2.5 py-0.5 text-[10px] font-extrabold text-yellow-300 group-hover:bg-yellow-400/20 transition">
                        Read Review →
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[10px] font-bold text-zinc-400 group-hover:text-white transition">
                        Season Info →
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Unified Founder's Cut Magazine Reader Modal (Matches Main Review Format!) */}
      {activeSeason && activeIndex !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-6"
          onClick={() => setActiveIndex(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`${seriesTitle} ${activeSeason.name} review`}
        >
          <div
            className="relative flex flex-col w-full max-w-3xl max-h-[90vh] rounded-3xl border border-yellow-400/25 bg-[#0d1019] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top gold accent bar */}
            <div className="h-1 w-full shrink-0 bg-gradient-to-r from-yellow-400 via-amber-500 to-yellow-400/20" />

            {/* Sticky Editorial Header */}
            <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#121624] px-5 sm:px-8 py-4 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <Link
                  href="/founder"
                  className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-yellow-400/50 bg-black shadow-sm shadow-yellow-400/20"
                >
                  <img
                    src="/images/founders-sarvan-brothers.jpg"
                    alt="The Sarvan Brothers"
                    className="h-full w-full object-cover object-top"
                  />
                </Link>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-yellow-400 truncate">
                      The Founder&apos;s Cut • {seriesTitle} — {activeSeason.name}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-white truncate">
                    By The Sarvan Brothers
                    {activeSeason.episodeCount
                      ? ` · ${activeSeason.episodeCount} ${activeSeason.episodeCount === 1 ? "ep" : "eps"}`
                      : ""}
                    {activeSeason.airDate
                      ? ` · ${formatMonthYear(activeSeason.airDate)}`
                      : ""}
                    {parsedReview ? ` · ${parsedReview.readingMinutes} min read` : ""}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {activeVerdict && activeSeason.score !== null && (
                  <span
                    className={`rounded-lg border px-2.5 py-1 text-xs font-black tabular-nums ${activeVerdict.badgeClass}`}
                  >
                    {formatScore(activeSeason.score)} / 5
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setActiveIndex(null)}
                  className="rounded-xl border border-white/10 bg-white/5 p-2 text-zinc-300 hover:bg-white/15 hover:text-white transition cursor-pointer"
                  aria-label="Close season review"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Article Body */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-9 py-6 sm:py-7 space-y-6">
              {/* 3-Perspective Season Scoreboard Strip (for aired seasons) */}
              {!activeUpcoming && (
                <div className="rounded-2xl border border-white/10 bg-[#111523] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-zinc-400">
                      {activeSeason.name} · Three Perspectives
                    </span>
                    {onRateSeason && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetNum = activeSeason.seasonNumber;
                          setActiveIndex(null);
                          onRateSeason(targetNum);
                        }}
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-black transition cursor-pointer ${
                          isCriticUser
                            ? "bg-purple-500 text-white hover:bg-purple-400"
                            : "bg-yellow-400 text-black hover:bg-yellow-300"
                        }`}
                      >
                        <Plus className="h-3 w-3" />
                        {isCriticUser
                          ? `Post Critic Review (${activeSeason.name})`
                          : `Rate ${activeSeason.name}`}
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="rounded-xl border border-white/10 bg-[#0b0e17] p-3 space-y-1">
                      <p className="flex items-center gap-1 text-[9.5px] font-extrabold uppercase tracking-wider text-yellow-400">
                        <Award className="h-3 w-3 shrink-0" />
                        Founder&apos;s Cut
                      </p>
                      <div className="flex items-baseline gap-1.5">
                        <span
                          className={`rounded-md px-2 py-0.5 text-sm font-black tabular-nums ${
                            activeVerdict
                              ? activeVerdict.scoreBgClass
                              : "bg-white/5 text-zinc-400"
                          }`}
                        >
                          {activeSeason.score !== null
                            ? `${formatScore(activeSeason.score)}/5`
                            : "—"}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-purple-400/20 bg-[#0b0e17] p-3 space-y-1">
                      <p className="flex items-center gap-1 text-[9.5px] font-extrabold uppercase tracking-wider text-purple-300">
                        <Star className="h-3 w-3 shrink-0 fill-purple-400 text-purple-300" />
                        Critics
                      </p>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`rounded-md px-2 py-0.5 text-sm font-black tabular-nums ${
                            activeCriticVerdict
                              ? activeCriticVerdict.scoreBgClass
                              : "bg-purple-500/10 text-purple-300"
                          }`}
                        >
                          {activeSeason.criticScore !== null
                            ? `${formatScore(activeSeason.criticScore)}/5`
                            : "—"}
                        </span>
                        <span className="text-[10px] text-zinc-400 font-semibold">
                          {activeSeason.criticReviewCount > 0
                            ? `${activeSeason.criticReviewCount}`
                            : "None"}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-[#0b0e17] p-3 space-y-1">
                      <p className="flex items-center gap-1 text-[9.5px] font-extrabold uppercase tracking-wider text-indigo-300">
                        <Users className="h-3 w-3 shrink-0" />
                        The Room
                      </p>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`rounded-md px-2 py-0.5 text-sm font-black tabular-nums ${
                            activeRoomVerdict
                              ? activeRoomVerdict.scoreBgClass
                              : "bg-white/5 text-zinc-400"
                          }`}
                        >
                          {activeSeason.roomScore !== null
                            ? `${formatScore(activeSeason.roomScore)}/5`
                            : "—"}
                        </span>
                        <span className="text-[10px] text-zinc-400 font-semibold">
                          {activeSeason.roomReviewCount > 0
                            ? `${activeSeason.roomReviewCount}`
                            : "None"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {parsedReview ? (
                <>
                  {parsedReview.headline && (
                    <header className="space-y-3">
                      <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white leading-[1.18]">
                        {parsedReview.headline}
                      </h2>
                      {parsedReview.subhead && (
                        <p className="border-l-2 border-yellow-400/75 pl-4 text-base sm:text-lg font-medium text-zinc-300 leading-relaxed">
                          {parsedReview.subhead}
                        </p>
                      )}
                    </header>
                  )}

                  {parsedReview.bodyParagraphs.length > 0 && (
                    <div className="space-y-4 text-[15px] sm:text-[16px] leading-[1.8]">
                      {parsedReview.bodyParagraphs.map((paragraph, idx) => (
                        <p
                          key={idx}
                          className={
                            idx === 0 && parsedReview.headline
                              ? "text-zinc-100"
                              : "text-zinc-300"
                          }
                        >
                          {paragraph}
                        </p>
                      ))}
                    </div>
                  )}

                  {/* Signature Two-Column Verdict Scorecard (Identical to Main Founder's Cut!) */}
                  {(activeVerdict ||
                    parsedReview.whatWorks ||
                    parsedReview.whatDoesnt) && (
                    <div className="rounded-2xl border border-white/12 bg-[#080a12] overflow-hidden shadow-xl">
                      <div className="flex items-center gap-2 border-b border-white/10 bg-white/[0.025] px-5 py-3">
                        <Sparkles className="h-3.5 w-3.5 text-yellow-400" />
                        <span className="text-xs font-black uppercase tracking-[0.14em] text-yellow-400">
                          The Founder&apos;s Cut Verdict — {seriesTitle} ({activeSeason.name})
                        </span>
                      </div>

                      {(parsedReview.whatWorks || parsedReview.whatDoesnt) && (
                        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-white/10">
                          {parsedReview.whatWorks && (
                            <div className="p-5 bg-emerald-500/[0.045] space-y-2">
                              <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-400">
                                <CheckCircle2 className="h-4 w-4 shrink-0" />
                                What Works
                              </div>
                              <p className="text-sm text-zinc-200 leading-relaxed">
                                {parsedReview.whatWorks}
                              </p>
                            </div>
                          )}

                          {parsedReview.whatDoesnt && (
                            <div className="p-5 bg-rose-500/[0.045] space-y-2">
                              <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-rose-400">
                                <XCircle className="h-4 w-4 shrink-0" />
                                What Doesn&apos;t
                              </div>
                              <p className="text-sm text-zinc-200 leading-relaxed">
                                {parsedReview.whatDoesnt}
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      {activeVerdict && activeSeason.score !== null && (
                        <div className="flex flex-col sm:flex-row sm:items-center gap-4 border-t border-white/10 bg-gradient-to-r from-white/[0.03] to-transparent p-5">
                          <div
                            className={`flex h-16 w-20 shrink-0 flex-col items-center justify-center rounded-2xl shadow-lg ${activeVerdict.scoreBgClass}`}
                          >
                            <span className="text-2xl font-black leading-none tabular-nums">
                              {formatScore(activeSeason.score)}
                            </span>
                            <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-80 mt-0.5">
                              out of 5
                            </span>
                          </div>

                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-zinc-400">
                                Final Call
                              </span>
                              <span
                                className={`text-xs font-extrabold ${activeVerdict.accentText}`}
                              >
                                • {activeVerdict.message}
                              </span>
                            </div>
                            <p className="text-sm sm:text-base font-bold text-white leading-snug">
                              {cleanedFinalCall || activeVerdict.message}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                /* Season without written review yet -> Clean Scoreboard + Synopsis */
                <div className="space-y-5">
                  <div className="flex items-start gap-4">
                    <div className="h-28 w-20 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-[#171b29]">
                      {activeSeason.posterUrl || seriesPosterUrl ? (
                        <img
                          src={activeSeason.posterUrl || seriesPosterUrl}
                          alt={activeSeason.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <Tv className="h-6 w-6 text-zinc-500" />
                        </div>
                      )}
                    </div>
                    <div className="space-y-1.5 min-w-0">
                      <h3 className="text-xl font-black text-white">
                        {seriesTitle} — {activeSeason.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                        {activeSeason.episodeCount && (
                          <span className="font-bold text-zinc-200">
                            {activeSeason.episodeCount}{" "}
                            {activeSeason.episodeCount === 1 ? "Episode" : "Episodes"}
                          </span>
                        )}
                        {activeSeason.airDate ? (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3 text-yellow-400" />
                            {isUpcomingDate(activeSeason.airDate)
                              ? `Premieres ${formatFullDate(activeSeason.airDate)}`
                              : `Premiered ${formatFullDate(activeSeason.airDate)}`}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                            <Calendar className="h-3 w-3" />
                            Release date TBA
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {activeVerdict && activeSeason.score !== null ? (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl border border-white/12 bg-[#080a12] p-5">
                      <div
                        className={`flex h-16 w-20 shrink-0 flex-col items-center justify-center rounded-2xl shadow-lg ${activeVerdict.scoreBgClass}`}
                      >
                        <span className="text-2xl font-black leading-none tabular-nums">
                          {formatScore(activeSeason.score)}
                        </span>
                        <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-80 mt-0.5">
                          out of 5
                        </span>
                      </div>
                      <div className="space-y-1">
                        <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-yellow-400">
                          Season {activeSeason.seasonNumber} Verdict
                        </p>
                        <p className="text-sm sm:text-base font-bold text-white">
                          {activeVerdict.message}
                        </p>
                      </div>
                    </div>
                  ) : isUpcomingDate(activeSeason.airDate) ? (
                    <div className="space-y-3">
                      {activeCriticVerdict && activeSeason.criticScore !== null && (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-purple-400/35 bg-purple-500/10 p-4">
                          <div className="flex items-center gap-3">
                            <span
                              className={`flex h-12 min-w-[56px] items-center justify-center rounded-xl px-2.5 text-lg font-black tabular-nums ${activeCriticVerdict.scoreBgClass}`}
                            >
                              {formatScore(activeSeason.criticScore)}/5
                            </span>
                            <div>
                              <p className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-purple-300">
                                <Star className="h-3 w-3 fill-purple-400 text-purple-300" />
                                Early Critics Score · {activeSeason.criticReviewCount}{" "}
                                {activeSeason.criticReviewCount === 1 ? "critic" : "critics"}
                              </p>
                              <p className="text-xs font-bold text-white mt-0.5">
                                {activeCriticVerdict.message}
                              </p>
                            </div>
                          </div>
                        </div>
                      )}
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-xs font-bold text-amber-300">
                        <span>
                          Coming Soon — Founder&apos;s Cut &amp; Room verdicts unlock once episodes premiere.
                        </span>
                        {isCriticUser && onRateSeason && (
                          <button
                            type="button"
                            onClick={() => {
                              const targetNum = activeSeason.seasonNumber;
                              setActiveIndex(null);
                              onRateSeason(targetNum);
                            }}
                            className="inline-flex items-center gap-1 rounded-full bg-purple-500 px-3 py-1.5 text-[11px] font-black text-white hover:bg-purple-400 transition cursor-pointer shrink-0"
                          >
                            <Plus className="h-3 w-3" />
                            Post Early Critic Review
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs text-zinc-400">
                      {isBrandNewDate(activeSeason.airDate)
                        ? "Freshly released — Season review calibrating soon."
                        : "Written season review coming soon."}
                    </div>
                  )}
                </div>
              )}

              {/* Compact Season Synopsis Footer (when present) */}
              {activeSeason.overview && (
                <div className="space-y-1.5 pt-4 border-t border-white/10">
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-zinc-400">
                    Official Season Synopsis
                  </p>
                  <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                    {activeSeason.overview}
                  </p>
                </div>
              )}
            </div>

            {/* Footer Prev / Next Season Navigation */}
            {seasons.length > 1 && (
              <div className="flex items-center justify-between gap-2 border-t border-white/10 px-5 sm:px-8 py-3.5 bg-[#0b0d14] shrink-0">
                <button
                  type="button"
                  disabled={activeIndex <= 0}
                  onClick={() =>
                    setActiveIndex((prev) =>
                      prev !== null && prev > 0 ? prev - 1 : prev
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:border-yellow-400/50 hover:text-white disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev Season
                </button>

                <span className="text-[11px] font-bold text-zinc-400 tabular-nums">
                  Season {activeSeason.seasonNumber} of {seasons.length}
                </span>

                <button
                  type="button"
                  disabled={activeIndex >= seasons.length - 1}
                  onClick={() =>
                    setActiveIndex((prev) =>
                      prev !== null && prev < seasons.length - 1
                        ? prev + 1
                        : prev
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:border-yellow-400/50 hover:text-white disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  Next Season
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
