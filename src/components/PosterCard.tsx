"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Award,
  Bell,
  BellRing,
  CalendarClock,
  Heart,
  Star,
  Ticket,
  Tv,
  Users,
} from "lucide-react";
import type { PublicTitleDTO } from "@/lib/serializers";
import { getDisplayWatchProviders } from "@/lib/feed";
import { formatScore } from "@/lib/scoring";
import { useAuth } from "./AuthProvider";

interface PosterCardProps {
  title: PublicTitleDTO;
  fluid?: boolean;
  highlightSource?: "founders" | "critics";
}

function formatShortRelease(
  releaseDate: string | null,
  releaseYear: number,
  isUpcoming: boolean
): string {
  if (!releaseDate) return String(releaseYear);
  const parsed = new Date(`${releaseDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return String(releaseYear);
  return parsed.toLocaleDateString(
    "en-US",
    isUpcoming
      ? { month: "short", day: "numeric", timeZone: "UTC" }
      : { month: "short", year: "numeric", timeZone: "UTC" }
  );
}

function formatCountdown(releaseDate: string | null): string {
  if (!releaseDate) return "Coming Soon";
  const target = Date.parse(`${releaseDate}T00:00:00Z`);
  if (Number.isNaN(target)) return "Coming Soon";
  const diffDays = Math.ceil((target - Date.now()) / (24 * 60 * 60 * 1000));
  if (diffDays <= 0) return "Releasing Now";
  if (diffDays === 1) return "Tomorrow";
  if (diffDays <= 30) return `In ${diffDays} Days`;
  return new Date(target).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function PosterCard({
  title,
  fluid = false,
  highlightSource = "founders",
}: PosterCardProps) {
  const isCriticHighlight =
    highlightSource === "critics" &&
    title.criticScore !== null &&
    title.criticVerdict !== null;
  const { watchlistIds, notifyingIds, toggleWatchlist, toggleNotify } =
    useAuth();
  const [busyWatchlist, setBusyWatchlist] = useState(false);
  const [busyNotify, setBusyNotify] = useState(false);

  const inWatchlist = watchlistIds.has(title.id);
  const isNotifying = notifyingIds.has(title.id);
  const providers = getDisplayWatchProviders(title);
  const primaryProvider = providers[0] ?? null;
  const extraProviderCount = Math.max(0, providers.length - 1);

  // Detect returning-season Coming Soon cards ("S24 · Super Wings" or "Super Wings — Season 24")
  // so we show a crisp season badge in the metadata row and never clip the season number!
  const returningSeasonMatch = title.isUpcoming
    ? title.title.match(/^S(\d+)\s*·\s*(.+)$/) ??
      title.title.match(/^(.+?)\s*[—–-]\s*Season\s+(\d+)$/i)
    : null;
  const upcomingSeasonNumber = returningSeasonMatch
    ? /^\d+$/.test(returningSeasonMatch[1])
      ? returningSeasonMatch[1]
      : returningSeasonMatch[2]
    : null;
  const displayTitle = returningSeasonMatch
    ? /^\d+$/.test(returningSeasonMatch[1])
      ? returningSeasonMatch[2]
      : returningSeasonMatch[1]
    : title.title;

  const handleHeartClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (busyWatchlist) return;
    setBusyWatchlist(true);
    try {
      await toggleWatchlist(title.id);
    } finally {
      setBusyWatchlist(false);
    }
  };

  const handleNotifyClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (busyNotify) return;
    setBusyNotify(true);
    try {
      await toggleNotify(title.id);
    } finally {
      setBusyNotify(false);
    }
  };

  return (
    <Link
      href={`/title/${title.slug}`}
      className={`group flex flex-col overflow-hidden rounded-2xl border bg-[#10131d] shadow-lg shadow-black/50 transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl hover:shadow-black/80 focus:outline-none ${
        title.isUpcoming
          ? "border-amber-400/25 hover:border-amber-400/60"
          : isCriticHighlight
            ? "border-purple-400/30 hover:border-purple-400/70"
            : "border-white/10 hover:border-yellow-400/50"
      } ${fluid ? "w-full" : "w-[156px] sm:w-[198px] shrink-0 snap-start"}`}
    >
      {/* Clean, unobstructed 2:3 Poster Artwork */}
      <div className="relative aspect-[2/3] w-full overflow-hidden bg-[#151927]">
        <img
          src={title.posterUrl}
          alt={title.title}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          loading="lazy"
        />
      </div>

      {/* Structured Metadata Footer — Zero overlap with artwork */}
      <div className="flex flex-1 flex-col justify-between gap-2.5 p-3">
        <div>
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 truncate">
              {title.type === "TV_SERIES" ? "TV" : "Movie"}
              {upcomingSeasonNumber ? (
                <>
                  {" "}•{" "}
                  <span className="text-amber-300 font-black">
                    S{upcomingSeasonNumber}
                  </span>
                </>
              ) : null}{" "}
              •{" "}
              {formatShortRelease(
                title.releaseDate,
                title.releaseYear,
                title.isUpcoming
              )}
            </span>
            <span className="text-[10px] font-medium text-zinc-500 truncate">
              {title.language}
            </span>
          </div>

          <div className="mt-1 flex items-center justify-between gap-1.5">
            <h3 className="line-clamp-1 text-sm font-extrabold text-white group-hover:text-yellow-300 transition flex-1 min-w-0">
              {displayTitle}
            </h3>

            {/* Direct Watchlist Heart Button */}
            <button
              type="button"
              onClick={handleHeartClick}
              disabled={busyWatchlist}
              aria-label={
                inWatchlist ? "Remove from Watchlist" : "Add to Watchlist"
              }
              title={
                inWatchlist ? "In My Watchlist (click to remove)" : "Add to Watchlist"
              }
              className={`shrink-0 rounded-full p-1 transition cursor-pointer ${
                inWatchlist
                  ? "text-rose-500 hover:bg-rose-500/15"
                  : "text-zinc-500 hover:bg-white/10 hover:text-rose-400"
              }`}
            >
              <Heart
                className={`h-4 w-4 transition-transform active:scale-90 ${
                  inWatchlist ? "fill-rose-500 text-rose-500" : ""
                }`}
              />
            </button>
          </div>

          {/* Compact Where to Watch Micro-Strip */}
          {primaryProvider && (
            <div className="mt-1.5 flex items-center gap-1.5 min-w-0">
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold truncate max-w-full ${
                  primaryProvider.type === "THEATER"
                    ? "border-yellow-400/35 bg-yellow-400/10 text-yellow-200"
                    : "border-white/10 bg-white/[0.04] text-zinc-300"
                }`}
              >
                {primaryProvider.type === "THEATER" ? (
                  <Ticket className="h-3 w-3 text-yellow-400 shrink-0" />
                ) : primaryProvider.logoUrl ? (
                  <img
                    src={primaryProvider.logoUrl}
                    alt={primaryProvider.name}
                    className="h-3.5 w-3.5 rounded-[3px] object-contain shrink-0"
                    loading="lazy"
                  />
                ) : (
                  <Tv className="h-3 w-3 text-zinc-400 shrink-0" />
                )}
                <span className="truncate">{primaryProvider.name}</span>
              </span>
              {extraProviderCount > 0 && (
                <span className="shrink-0 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-bold text-zinc-400 tabular-nums">
                  +{extraProviderCount}
                </span>
              )}
            </div>
          )}
        </div>

        {title.isUpcoming ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/35 bg-amber-400/15 px-2 py-0.5 font-bold text-amber-200 truncate">
                <CalendarClock className="h-3 w-3 shrink-0" />
                {formatCountdown(title.releaseDate)}
              </span>
              {title.criticScore !== null && title.criticVerdict && (
                <span
                  title={`Early Critics Score (${title.criticReviewCount} ${title.criticReviewCount === 1 ? "review" : "reviews"})`}
                  className={`inline-flex shrink-0 items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-black tabular-nums ${title.criticVerdict.badgeClass}`}
                >
                  <Star className="h-2.5 w-2.5 shrink-0 fill-current" />
                  {formatScore(title.criticScore)}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleNotifyClick}
              disabled={busyNotify}
              className={`w-full inline-flex items-center justify-center gap-1.5 truncate rounded-lg border px-2 py-1.5 text-[11px] font-extrabold tracking-wide transition cursor-pointer ${
                isNotifying
                  ? "border-yellow-400 bg-yellow-400 text-black hover:bg-yellow-300"
                  : "border-yellow-400/35 bg-yellow-400/10 text-yellow-300 hover:bg-yellow-400/20"
              }`}
            >
              {isNotifying ? (
                <>
                  <BellRing className="h-3 w-3 shrink-0" />
                  Notification Set ✓
                </>
              ) : (
                <>
                  <Bell className="h-3 w-3 shrink-0" />
                  Notify Me
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {/* Clean Active-Pillar Scores Row (hides empty "—" pills, shows counts when rated!) */}
            {(() => {
              const hasFounder = title.hasFoundersCut !== false;
              const hasCritics = title.criticScore !== null && title.criticVerdict !== null;
              const hasRoom = title.roomScore !== null && title.roomVerdict !== null;
              const activeCount =
                (hasFounder ? 1 : 0) + (hasCritics ? 1 : 0) + (hasRoom ? 1 : 0);
              const isThreePills = activeCount === 3;
              const containerClass = isThreePills
                ? "flex items-center gap-1"
                : activeCount === 2
                  ? "grid grid-cols-2 gap-1"
                  : "grid grid-cols-1 gap-1";
              const pillSizeClass = isThreePills
                ? "flex-auto whitespace-nowrap px-1 py-0.5 text-[10px]"
                : "px-1.5 py-0.5 text-[11px]";

              return (
                <div className={containerClass}>
                  {hasFounder && (
                    <span
                      title="The Founder's Cut"
                      className={`inline-flex items-center justify-center gap-0.5 rounded-md tabular-nums ${pillSizeClass} ${
                        isCriticHighlight
                          ? `border font-bold ${title.foundersCutVerdict.badgeClass}`
                          : `font-black ${title.foundersCutVerdict.scoreBgClass}`
                      }`}
                    >
                      <Award className={`${isThreePills ? "h-2.5 w-2.5" : "h-3 w-3"} shrink-0`} />
                      {formatScore(title.foundersCutScore)}
                      {activeCount === 1 && (
                        <span className="text-[9px] font-bold opacity-80 ml-0.5">
                          /5
                        </span>
                      )}
                    </span>
                  )}

                  {hasCritics && (
                    <span
                      title={`Approved Critics (${title.criticReviewCount} ${
                        title.criticReviewCount === 1 ? "review" : "reviews"
                      })`}
                      className={`inline-flex items-center justify-center gap-0.5 rounded-md tabular-nums ${pillSizeClass} ${
                        isCriticHighlight
                          ? "bg-purple-500 text-white font-black shadow-sm shadow-purple-500/40"
                          : `border font-bold ${title.criticVerdict!.badgeClass}`
                      }`}
                    >
                      <Star className="h-2.5 w-2.5 shrink-0 fill-current" />
                      <span>{formatScore(title.criticScore!)}</span>
                      {title.criticReviewCount > 0 && (
                        <span className="text-[8.5px] opacity-75">
                          ({title.criticReviewCount})
                        </span>
                      )}
                    </span>
                  )}

                  {hasRoom && (
                    <span
                      title={`The Room (${title.roomReviewCount} audience ${
                        title.roomReviewCount === 1 ? "review" : "reviews"
                      })`}
                      className={`inline-flex items-center justify-center gap-0.5 rounded-md border font-bold tabular-nums ${pillSizeClass} ${title.roomVerdict!.badgeClass}`}
                    >
                      <Users className={`${isThreePills ? "h-2.5 w-2.5" : "h-3 w-3"} shrink-0`} />
                      <span>{formatScore(title.roomScore!)}</span>
                      {title.roomReviewCount > 0 && (
                        <span className="text-[8.5px] opacity-75">
                          ({title.roomReviewCount})
                        </span>
                      )}
                    </span>
                  )}
                </div>
              );
            })()}

            {/* Dedicated Full-Width Verdict Tag */}
            {(isCriticHighlight || title.hasFoundersCut === false) && title.criticVerdict ? (
              <div className="w-full truncate rounded-lg border border-purple-400/35 bg-purple-500/15 px-2 py-1 text-center text-[11px] font-bold tracking-wide text-purple-200">
                ★ {title.criticVerdict.shortTag}
              </div>
            ) : title.hasFoundersCut === false && title.roomVerdict ? (
              <div
                className={`w-full truncate rounded-lg border px-2 py-1 text-center text-[11px] font-bold tracking-wide ${title.roomVerdict.badgeClass}`}
              >
                {title.roomVerdict.shortTag}
              </div>
            ) : title.hasFoundersCut === false ? (
              <div className="w-full truncate rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-center text-[11px] font-bold tracking-wide text-zinc-400">
                Not Yet Scored
              </div>
            ) : (
              <div
                className={`w-full truncate rounded-lg border px-2 py-1 text-center text-[11px] font-bold tracking-wide ${title.foundersCutVerdict.badgeClass}`}
              >
                {title.foundersCutVerdict.shortTag}
              </div>
            )}
          </div>
        )}
      </div>
    </Link>
  );
}
