"use client";

import React from "react";
import Link from "next/link";
import { Trash2, ArrowUpRight, Image as ImageIcon, ExternalLink } from "lucide-react";
import type { RoomReviewDTO } from "@/lib/serializers";
import { withCriticReferralUtm } from "@/lib/critics";
import { CriticBadge, VerifiedBadge } from "./VerifiedBadge";
import { UserAvatar } from "./UserAvatar";
import {
  formatScore,
  getVerdict,
  type MediaType,
  type VerdictTier,
} from "@/lib/scoring";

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
  isClassic?: boolean;
  isCurrentUser: boolean;
  isFollowedReviewer?: boolean;
  canAdminDelete: boolean;
  onDelete: (reviewId: string) => void;
  /** Compact fixed-width card mode for the horizontal RT-style carousel */
  carouselMode?: boolean;
  /** Show Season X / Overall Series pill on multi-season TV series */
  showSeasonTag?: boolean;
  onExpandReview?: (review: RoomReviewDTO) => void;
  onShareCard?: (review: RoomReviewDTO) => void;
}

export function RoomReviewCard({
  review,
  mediaType,
  isClassic = false,
  isCurrentUser,
  isFollowedReviewer = false,
  canAdminDelete,
  onDelete,
  carouselMode = false,
  showSeasonTag = false,
  onExpandReview,
  onShareCard,
}: RoomReviewCardProps) {
  const verdict = getVerdict(review.score, mediaType, { isClassic });
  const commentText = review.comment?.trim() ?? "";
  const lineCount = commentText ? commentText.split("\n").length : 0;
  const isTruncated =
    carouselMode && (commentText.length > 200 || lineCount > 5);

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

      <div
        className={`flex-1 flex flex-col justify-between p-5 gap-3.5 ${
          carouselMode ? "" : "pl-6"
        }`}
      >
        <div className="space-y-3">
          {/* Reviewer header (clickable -> public member profile!) */}
          <div className="flex items-start justify-between gap-2.5">
            <Link
              href={`/member/${review.userId}`}
              className="group/member flex items-center gap-2.5 min-w-0"
              title={`View all reviews by ${review.userName}`}
            >
              <UserAvatar
                name={review.userName}
                avatarUrl={review.userAvatarUrl}
                sizeClass="h-10 w-10"
                shapeClass="rounded-full"
                ringClass="ring-1 ring-white/15 group-hover/member:ring-yellow-400/60 transition"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-extrabold text-white group-hover/member:text-yellow-300 transition truncate">
                    {review.userName}
                  </p>
                  {review.userIsCritic ? (
                    <CriticBadge publication={review.userCriticPublication} />
                  ) : review.userVerified ? (
                    <VerifiedBadge />
                  ) : null}
                  {isCurrentUser && (
                    <span className="rounded bg-yellow-400/15 border border-yellow-400/30 px-1.5 py-0.5 text-[9px] font-bold text-yellow-300 shrink-0">
                      You
                    </span>
                  )}
                  {!isCurrentUser && isFollowedReviewer && (
                    <span className="rounded bg-emerald-500/15 border border-emerald-400/35 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300 shrink-0">
                      Following
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-zinc-500 mt-0.5 truncate">
                  {review.userIsCritic && review.userCriticPublication
                    ? `${review.userCriticPublication} · ${formatRelativeDate(review.updatedAt)}`
                    : formatRelativeDate(review.updatedAt)}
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

          {/* Clean Verdict Tag (The Room only — keep Critic cards purely in the critic's own voice!) + Optional Season Pill */}
          {((review.seasonNumber > 0 || (showSeasonTag && mediaType === "TV_SERIES")) || !review.userIsCritic) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {(review.seasonNumber > 0 || (showSeasonTag && mediaType === "TV_SERIES")) && (
                <span className="inline-flex items-center rounded-full border border-yellow-400/35 bg-yellow-400/12 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-yellow-300 shrink-0">
                  {review.seasonNumber > 0
                    ? `Season ${review.seasonNumber}`
                    : "Overall Series"}
                </span>
              )}
              {!review.userIsCritic && (
                <div className="inline-flex items-center gap-1.5 rounded-full border border-white/8 bg-white/[0.03] px-2.5 py-1 text-[11px] font-semibold max-w-full">
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${tierStripeClass(verdict.tier)}`}
                  />
                  <span className={`${verdict.accentText} truncate`}>
                    {verdict.message}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Exact user comment preserving line breaks & spacing */}
          {commentText ? (
            <p
              className={`text-sm text-zinc-200 leading-relaxed whitespace-pre-line break-words ${
                carouselMode ? "line-clamp-5" : ""
              }`}
            >
              {commentText}
            </p>
          ) : review.userIsCritic && !review.externalReviewUrl ? (
            <p className="text-xs italic text-zinc-500">
              Star rating submitted · No written blurb added yet.
            </p>
          ) : null}

          {/* Direct outbound link back to Approved Critic's full review on their website */}
          {review.userIsCritic && review.externalReviewUrl && (
            <div className="pt-0.5">
              <a
                href={withCriticReferralUtm(review.externalReviewUrl)}
                target="_blank"
                rel="noopener"
                className="inline-flex items-center gap-1.5 rounded-lg border border-purple-400/35 bg-purple-500/12 px-3 py-1.5 text-xs font-bold text-purple-200 hover:bg-purple-500/22 hover:border-purple-300/60 transition"
              >
                <span>
                  Read Full Review
                  {review.userCriticPublication
                    ? ` at ${review.userCriticPublication}`
                    : ""}
                </span>
                <ExternalLink className="h-3 w-3 shrink-0" />
              </a>
            </div>
          )}
        </div>

        {/* Bottom subtle footer: See more + Share Card + View Profile link */}
        <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-white/8 text-[11px]">
          <div className="flex items-center gap-3">
            {isTruncated && onExpandReview ? (
              <button
                type="button"
                onClick={() => onExpandReview(review)}
                className="font-bold text-yellow-300 hover:text-yellow-200 transition cursor-pointer"
              >
                See more
              </button>
            ) : (
              <span className={review.userIsCritic ? "text-purple-300 font-semibold" : "text-zinc-600"}>
                {review.userIsCritic ? "Approved Critic" : "The Room"}
              </span>
            )}
            {isCurrentUser && onShareCard && (
              <button
                type="button"
                onClick={() => onShareCard(review)}
                className="inline-flex items-center gap-1 font-semibold text-yellow-300/90 hover:text-yellow-200 transition cursor-pointer"
                title="Share your verdict as an Instagram Story card"
              >
                <ImageIcon className="h-3 w-3" />
                Share My Card
              </button>
            )}
          </div>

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
