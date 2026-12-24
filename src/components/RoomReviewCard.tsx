"use client";

import React from "react";
import Link from "next/link";
import { Trash2, ArrowUpRight } from "lucide-react";
import type { RoomReviewDTO } from "@/lib/serializers";
import {
  formatScore,
  getVerdict,
  type MediaType,
  type VerdictTier,
} from "@/lib/scoring";

export interface CategoryRating {
  label: string;
  score: number;
  max: number;
}

export interface ParsedRoomComment {
  categories: CategoryRating[];
  proseParagraphs: string[];
}

export function parseRoomComment(raw: string): ParsedRoomComment {
  const categories: CategoryRating[] = [];
  const proseLines: string[] = [];

  for (const line of raw.replace(/\r\n/g, "\n").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) {
      proseLines.push("");
      continue;
    }
    const match = trimmed.match(
      /^([A-Za-z][A-Za-z0-9 &/'-]{1,24})\s*[:\-–]\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/
    );
    if (match) {
      const score = Number(match[2]);
      const max = Number(match[3]);
      if (!Number.isNaN(score) && !Number.isNaN(max) && max > 0 && score <= max) {
        categories.push({
          label: match[1].trim(),
          score,
          max,
        });
        continue;
      }
    }
    proseLines.push(trimmed);
  }

  const proseParagraphs = proseLines
    .join("\n")
    .split(/\n\s*\n+/)
    .map((p) => p.replace(/\n+/g, "\n").trim())
    .filter(Boolean);

  return { categories, proseParagraphs };
}

export function tierStripeClass(tier: VerdictTier): string {
  switch (tier) {
    case "premium":
      return "bg-emerald-500";
    case "theater":
      return "bg-lime-400";
    case "flex":
      return "bg-yellow-400";
    case "home":
      return "bg-orange-400";
    case "skip":
      return "bg-red-600";
  }
}

export function formatRelativeDate(isoDate: string): string {
  const date = new Date(isoDate);
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins >= 0 && mins < 60) return `${Math.max(1, mins)}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours >= 1 && hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days >= 1 && days <= 7) return `${days}d ago`;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

interface RoomReviewCardProps {
  review: RoomReviewDTO;
  mediaType: MediaType;
  isCurrentUser: boolean;
  canAdminDelete: boolean;
  onDelete: (reviewId: string) => void;
  /** Compact fixed-width card mode for the horizontal RT-style carousel */
  carouselMode?: boolean;
  onExpandReview?: (review: RoomReviewDTO) => void;
}

export function RoomReviewCard({
  review,
  mediaType,
  isCurrentUser,
  canAdminDelete,
  onDelete,
  carouselMode = false,
  onExpandReview,
}: RoomReviewCardProps) {
  const verdict = getVerdict(review.score, mediaType);
  const parsed = review.comment ? parseRoomComment(review.comment) : null;
  const fullProse = parsed ? parsed.proseParagraphs.join(" ") : "";
  const isTruncated =
    carouselMode &&
    (fullProse.length > 180 || (parsed?.categories.length ?? 0) > 6);

  return (
    <article
      className={`relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#121623] to-[#0d1019] transition hover:border-white/20 flex flex-col justify-between ${
        carouselMode
          ? "w-[310px] sm:w-[340px] shrink-0 snap-start min-h-[235px]"
          : "w-full"
      }`}
    >
      {/* Score-colored top bar in carousel mode, left bar in list mode */}
      {carouselMode ? (
        <div className={`h-1 w-full ${tierStripeClass(verdict.tier)}`} />
      ) : (
        <div
          className={`absolute inset-y-0 left-0 w-1 ${tierStripeClass(verdict.tier)}`}
        />
      )}

      <div className={`flex-1 flex flex-col justify-between p-5 gap-3.5 ${carouselMode ? "" : "pl-6"}`}>
        <div className="space-y-3">
          {/* Reviewer header (clickable -> public member profile!) */}
          <div className="flex items-start justify-between gap-2.5">
            <Link
              href={`/member/${review.userId}`}
              className="group/member flex items-center gap-2.5 min-w-0"
              title={`View all reviews by ${review.userName}`}
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 text-xs font-black text-white uppercase ring-1 ring-white/15 group-hover/member:ring-yellow-400/60 transition">
                {review.userName.slice(0, 2)}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-extrabold text-white group-hover/member:text-yellow-300 transition truncate">
                    {review.userName}
                  </p>
                  {isCurrentUser && (
                    <span className="rounded bg-yellow-400/15 border border-yellow-400/30 px-1.5 py-0.5 text-[9px] font-bold text-yellow-300 shrink-0">
                      You
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  {formatRelativeDate(review.updatedAt)}
                </p>
              </div>
            </Link>

            <div className="flex items-center gap-1.5 shrink-0">
              <div
                className={`flex items-center gap-1 rounded-xl border px-2.5 py-1.5 ${verdict.badgeClass}`}
              >
                <span className="text-sm font-black tabular-nums leading-none">
                  {formatScore(review.score)}
                </span>
                <span className="text-[10px] font-bold opacity-75">/5</span>
              </div>

              {canAdminDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(review.id)}
                  className="rounded-lg border border-white/10 p-1.5 text-zinc-500 hover:border-rose-500/40 hover:text-rose-400 transition cursor-pointer"
                  title="Remove review (Admin)"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Verdict Tag */}
          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/8 bg-white/[0.03] px-2.5 py-1 text-[11px] font-semibold max-w-full">
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${tierStripeClass(verdict.tier)}`}
            />
            <span className={`${verdict.accentText} truncate`}>
              {verdict.shortTag} · {verdict.message}
            </span>
          </div>

          {/* Smart mini category chips */}
          {parsed && parsed.categories.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {(carouselMode
                ? parsed.categories.slice(0, 6)
                : parsed.categories
              ).map((cat, idx) => {
                const normalized5 = (cat.score / cat.max) * 5;
                const catVerdict = getVerdict(normalized5, mediaType);
                return (
                  <div
                    key={`${cat.label}-${idx}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#080a10] px-2.5 py-1"
                  >
                    <span className="text-[11px] font-semibold text-zinc-300">
                      {cat.label}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-black tabular-nums ${catVerdict.scoreBgClass}`}
                    >
                      {cat.score}/{cat.max}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Review Prose */}
          {parsed && parsed.proseParagraphs.length > 0 && (
            <div
              className={`text-sm text-zinc-200 leading-relaxed ${
                carouselMode ? "line-clamp-4" : "space-y-2.5"
              }`}
            >
              {carouselMode ? (
                <p>{fullProse}</p>
              ) : (
                parsed.proseParagraphs.map((para, idx) => (
                  <p key={idx} className="whitespace-pre-line">
                    {para}
                  </p>
                ))
              )}
            </div>
          )}
        </div>

        {/* Bottom subtle footer: Read more + View Profile link */}
        <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-white/8 text-[11px]">
          {isTruncated && onExpandReview ? (
            <button
              type="button"
              onClick={() => onExpandReview(review)}
              className="font-bold text-yellow-300 hover:text-yellow-200 transition cursor-pointer"
            >
              See more
            </button>
          ) : (
            <span className="text-zinc-600">The Room</span>
          )}

          <Link
            href={`/member/${review.userId}`}
            className="inline-flex items-center gap-1 font-semibold text-zinc-400 hover:text-yellow-300 transition"
          >
            View profile
            <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
      </div>
    </article>
  );
}
