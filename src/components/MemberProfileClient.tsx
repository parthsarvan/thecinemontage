"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  Film,
  Tv,
  Share2,
  Check,
  Award,
  Users,
  Sparkles,
  UserPlus,
  UserCheck,
  Image as ImageIcon,
  ShieldBan,
  UserMinus,
  X,
  Loader2,
  ExternalLink,
} from "lucide-react";
import { formatScore, getVerdict } from "@/lib/scoring";
import type { MemberPublicProfileDTO } from "@/lib/memberProfile";
import { useAuth } from "./AuthProvider";
import { tierStripeClass, formatRelativeDate } from "./RoomReviewCard";
import { CriticBadge, VerifiedBadge } from "./VerifiedBadge";
import { UserAvatar } from "./UserAvatar";
import {
  ShareVerdictCardModal,
  type VerdictCardData,
} from "./ShareVerdictCardModal";

interface ConnectionUser {
  id: string;
  name: string;
  emailVerified?: boolean;
  isCritic?: boolean;
  criticPublication?: string | null;
  reviewCount: number;
  since: string;
  isFollowing: boolean;
  isSelf: boolean;
}

export function MemberProfileClient({
  member,
}: {
  member: MemberPublicProfileDTO;
}) {
  const {
    user,
    followingIds,
    blockedIds,
    toggleFollow,
    blockUser,
    unblockUser,
  } = useAuth();
  const [tab, setTab] = useState<"ALL" | "MOVIE" | "TV_SERIES">("ALL");
  const [copied, setCopied] = useState(false);
  const [followerCount, setFollowerCount] = useState(member.followerCount);
  const [followingCount, setFollowingCount] = useState(member.followingCount);
  const [localFollowing, setLocalFollowing] = useState(member.isFollowing);
  const [localBlocked, setLocalBlocked] = useState(member.isBlockedByViewer);
  const [togglingFollow, setTogglingFollow] = useState(false);
  const [togglingBlock, setTogglingBlock] = useState(false);
  const [confirmBlockTarget, setConfirmBlockTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [cardModalData, setCardModalData] = useState<VerdictCardData | null>(
    null
  );

  // Followers / Following modal state
  const [connectionsTab, setConnectionsTab] = useState<
    "followers" | "following" | null
  >(null);
  const [connections, setConnections] = useState<ConnectionUser[]>([]);
  const [loadingConnections, setLoadingConnections] = useState(false);

  const isSelf = user ? user.userId === member.id : member.isSelf;
  const isBlockedByViewer = user
    ? blockedIds.has(member.id) || localBlocked
    : false;
  const isFollowing =
    user && !isBlockedByViewer
      ? followingIds.has(member.id) || localFollowing
      : false;

  const filtered = member.reviews.filter((r) => {
    if (tab === "ALL") return true;
    return r.title.type === tab;
  });

  const loadConnections = useCallback(
    async (which: "followers" | "following") => {
      setConnectionsTab(which);
      setLoadingConnections(true);
      try {
        const res = await fetch(
          `/api/members/${member.id}/connections?tab=${which}`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const data = await res.json();
          setConnections(data.users ?? []);
        }
      } finally {
        setLoadingConnections(false);
      }
    },
    [member.id]
  );

  useEffect(() => {
    if (!connectionsTab && !confirmBlockTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setConfirmBlockTarget(null);
        setConnectionsTab(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [connectionsTab, confirmBlockTarget]);

  const handleFollowClick = async () => {
    if (togglingFollow || isSelf || isBlockedByViewer || member.viewerIsBlocked)
      return;
    setTogglingFollow(true);
    try {
      const res = await toggleFollow(member.id);
      if (res) {
        setLocalFollowing(res.following);
        setFollowerCount(res.followerCount);
      }
    } finally {
      setTogglingFollow(false);
    }
  };

  const handleConfirmBlock = async () => {
    if (!confirmBlockTarget || togglingBlock) return;
    setTogglingBlock(true);
    try {
      const ok = await blockUser(confirmBlockTarget.id);
      if (ok) {
        if (confirmBlockTarget.id === member.id) {
          setLocalBlocked(true);
          if (localFollowing) {
            setLocalFollowing(false);
            setFollowerCount((c) => Math.max(0, c - 1));
          }
        }
        // Remove blocked person from currently open connections list
        setConnections((prev) =>
          prev.filter((u) => u.id !== confirmBlockTarget.id)
        );
        if (isSelf && connectionsTab === "followers") {
          setFollowerCount((c) => Math.max(0, c - 1));
        }
        if (isSelf && connectionsTab === "following") {
          setFollowingCount((c) => Math.max(0, c - 1));
        }
        setConfirmBlockTarget(null);
      }
    } finally {
      setTogglingBlock(false);
    }
  };

  const handleUnblockProfile = async () => {
    setTogglingBlock(true);
    try {
      const ok = await unblockUser(member.id);
      if (ok) setLocalBlocked(false);
    } finally {
      setTogglingBlock(false);
    }
  };

  const handleRemoveFollower = async (followerId: string) => {
    const res = await fetch(`/api/members/followers/${followerId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      const data = await res.json();
      setConnections((prev) => prev.filter((u) => u.id !== followerId));
      setFollowerCount(Number(data.followerCount ?? Math.max(0, followerCount - 1)));
    }
  };

  const handleUnfollowFromList = async (targetId: string) => {
    const res = await toggleFollow(targetId);
    if (res && !res.following) {
      if (isSelf && connectionsTab === "following") {
        setConnections((prev) => prev.filter((u) => u.id !== targetId));
        setFollowingCount((c) => Math.max(0, c - 1));
      }
    }
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/member/${member.id}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${member.name}'s Reviews on theCineMontage`,
          text: `Check out ${member.name}'s movie & TV verdicts in The Room on theCineMontage.`,
          url,
        });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // dismissed
    }
  };

  const memberSinceFormatted = new Date(member.memberSince).toLocaleDateString(
    "en-US",
    { month: "long", year: "numeric" }
  );

  const avgVerdict =
    member.averageScore !== null
      ? getVerdict(member.averageScore, "MOVIE")
      : null;

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 pt-24 pb-20 space-y-8">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white transition"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Home
      </Link>

      {/* Member Header Card */}
      <header className="relative overflow-hidden rounded-3xl border border-white/12 bg-gradient-to-br from-[#141827] via-[#101320] to-[#0a0c14] p-6 sm:p-8 shadow-2xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4 sm:gap-5">
            <UserAvatar
              name={member.name}
              avatarUrl={member.avatarUrl}
              sizeClass="h-16 w-16 sm:h-20 sm:w-20"
              textClass="text-xl sm:text-2xl"
              shapeClass="rounded-2xl"
              ringClass="ring-2 ring-white/15 shadow-lg shadow-indigo-500/20"
              gradientClass="bg-gradient-to-br from-indigo-500 via-purple-600 to-fuchsia-600"
            />
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                {member.isCritic ? (
                  <CriticBadge
                    variant="pill"
                    publication={member.criticPublication}
                  />
                ) : member.emailVerified ? (
                  <VerifiedBadge variant="pill" />
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-zinc-300">
                    <Users className="h-3 w-3" />
                    Standard Member
                  </span>
                )}

                {member.isCritic && member.criticPublication && (
                  <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[10px] font-bold text-zinc-200">
                    {member.criticPublication}
                  </span>
                )}

                {member.tasteMatch && !isBlockedByViewer && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                      member.tasteMatch.percentage >= 75
                        ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
                        : member.tasteMatch.percentage >= 50
                          ? "border-yellow-400/40 bg-yellow-400/15 text-yellow-200"
                          : "border-orange-400/40 bg-orange-400/15 text-orange-200"
                    }`}
                  >
                    <Sparkles className="h-3 w-3" />
                    {member.tasteMatch.percentage}% Taste Match ·{" "}
                    {member.tasteMatch.sharedCount} shared
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-center gap-2">
                <span>{member.name}</span>
                {member.isCritic ? (
                  <CriticBadge size="md" publication={member.criticPublication} />
                ) : member.emailVerified ? (
                  <VerifiedBadge size="md" />
                ) : null}
              </h1>

              {/* Clickable Followers & Following Counters */}
              <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-zinc-500" />
                  Member since {memberSinceFormatted}
                </span>
                <span>•</span>
                <button
                  type="button"
                  onClick={() => loadConnections("followers")}
                  className="hover:text-yellow-300 transition cursor-pointer"
                >
                  <strong className="text-white tabular-nums">
                    {followerCount}
                  </strong>{" "}
                  {followerCount === 1 ? "Follower" : "Followers"}
                </button>
                <span>•</span>
                <button
                  type="button"
                  onClick={() => loadConnections("following")}
                  className="hover:text-yellow-300 transition cursor-pointer"
                >
                  <strong className="text-white tabular-nums">
                    {followingCount}
                  </strong>{" "}
                  Following
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
            {!isSelf && !isBlockedByViewer && !member.viewerIsBlocked && (
              <button
                type="button"
                disabled={togglingFollow}
                onClick={handleFollowClick}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-black transition cursor-pointer ${
                  isFollowing
                    ? "border border-emerald-400/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                    : "bg-yellow-400 text-black hover:bg-yellow-300 shadow-md shadow-yellow-400/15"
                }`}
              >
                {isFollowing ? (
                  <>
                    <UserCheck className="h-3.5 w-3.5" />
                    Following
                  </>
                ) : (
                  <>
                    <UserPlus className="h-3.5 w-3.5" />
                    Follow
                  </>
                )}
              </button>
            )}

            {!isSelf && user && (
              isBlockedByViewer ? (
                <button
                  type="button"
                  disabled={togglingBlock}
                  onClick={handleUnblockProfile}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-500/15 px-3.5 py-2.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25 transition cursor-pointer"
                >
                  <ShieldBan className="h-3.5 w-3.5" />
                  Unblock
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setConfirmBlockTarget({ id: member.id, name: member.name })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs font-bold text-zinc-300 hover:border-rose-500/45 hover:bg-rose-500/15 hover:text-rose-200 transition cursor-pointer"
                  title={`Block ${member.name}`}
                >
                  <ShieldBan className="h-3.5 w-3.5" />
                  Block
                </button>
              )
            )}

            {isSelf && (
              <Link
                href="/wrapped"
                className="inline-flex items-center gap-1.5 rounded-xl bg-yellow-400 px-4 py-2.5 text-xs font-black text-black hover:bg-yellow-300 transition"
              >
                <Sparkles className="h-3.5 w-3.5" />
                My Diary &amp; Wrapped
              </Link>
            )}

            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold text-white hover:border-yellow-400/50 hover:text-yellow-300 transition cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Link Copied
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5" />
                  Share
                </>
              )}
            </button>
          </div>
        </div>

        {/* Stats Strip */}
        <div className="mt-6 grid grid-cols-3 gap-3 border-t border-white/10 pt-5">
          <div className="rounded-2xl border border-white/8 bg-[#090b12]/80 px-4 py-3">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500">
              Total Reviews
            </p>
            <p className="mt-1 text-xl sm:text-2xl font-black text-white tabular-nums">
              {member.reviewCount}
            </p>
          </div>
          <div className="rounded-2xl border border-white/8 bg-[#090b12]/80 px-4 py-3">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500">
              Avg Score Given
            </p>
            <p
              className={`mt-1 text-xl sm:text-2xl font-black tabular-nums ${
                avgVerdict ? avgVerdict.accentText : "text-zinc-500"
              }`}
            >
              {member.averageScore !== null
                ? `${formatScore(member.averageScore)} / 5`
                : "—"}
            </p>
          </div>
          <div className="rounded-2xl border border-white/8 bg-[#090b12]/80 px-4 py-3">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500">
              Breakdown
            </p>
            <p className="mt-1 text-xs sm:text-sm font-bold text-zinc-200">
              {member.movieCount} Movies · {member.seriesCount} Series
            </p>
          </div>
        </div>
      </header>

      {isBlockedByViewer ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-950/15 p-10 text-center space-y-3">
          <ShieldBan className="mx-auto h-7 w-7 text-rose-400" />
          <p className="text-base font-bold text-white">
            You blocked {member.name}
          </p>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-md mx-auto">
            They can&apos;t follow you and their reviews are hidden from The
            Room while blocked.
          </p>
          <button
            type="button"
            disabled={togglingBlock}
            onClick={handleUnblockProfile}
            className="mt-1 rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20 transition cursor-pointer"
          >
            Unblock {member.name}
          </button>
        </div>
      ) : (
        <>
          {/* Filter Tabs */}
          <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#10131d] p-1">
              {[
                {
                  id: "ALL" as const,
                  label: `All (${member.reviewCount})`,
                  icon: Sparkles,
                },
                {
                  id: "MOVIE" as const,
                  label: `Movies (${member.movieCount})`,
                  icon: Film,
                },
                {
                  id: "TV_SERIES" as const,
                  label: `TV Series (${member.seriesCount})`,
                  icon: Tv,
                },
              ].map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
                      active
                        ? "bg-yellow-400 text-black shadow-sm"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    <item.icon className="h-3.5 w-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Member Review Feed */}
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#10131d]/70 p-12 text-center space-y-2">
              <p className="text-base font-bold text-white">
                No reviews in this category yet
              </p>
              <p className="text-sm text-zinc-400">
                {member.name} hasn&apos;t posted any{" "}
                {tab === "MOVIE"
                  ? "movie"
                  : tab === "TV_SERIES"
                    ? "TV series"
                    : ""}{" "}
                reviews in The Room yet.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filtered.map((rev) => (
                <article
                  key={rev.id}
                  className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#121623] to-[#0d1019] pl-1 transition hover:border-white/20"
                >
                  <div
                    className={`absolute inset-y-0 left-0 w-1 ${tierStripeClass(
                      rev.verdict.tier
                    )}`}
                  />

                  <div className="p-5 sm:p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <Link
                        href={`/title/${rev.title.slug}`}
                        className="group flex items-center gap-4 min-w-0"
                      >
                        <div className="h-20 w-14 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-[#08090d]">
                          <img
                            src={rev.title.posterUrl}
                            alt={rev.title.title}
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                          />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                            <span className="text-yellow-300">
                              {rev.title.type === "TV_SERIES"
                                ? "TV Series"
                                : "Movie"}
                            </span>
                            <span>•</span>
                            <span>{rev.title.releaseYear}</span>
                            <span>•</span>
                            <span>{rev.title.language}</span>
                          </div>
                          <h2 className="text-base sm:text-lg font-black text-white group-hover:text-yellow-300 transition truncate">
                            {rev.title.title}
                          </h2>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                            <span className="inline-flex items-center gap-1">
                              <Award className="h-3 w-3 text-yellow-400" />
                              Founder&apos;s Cut:{" "}
                              <strong
                                className={
                                  rev.title.foundersCutVerdict.accentText
                                }
                              >
                                {formatScore(rev.title.foundersCutScore)}/5
                              </strong>
                            </span>
                            <span>•</span>
                            <span>
                              Reviewed {formatRelativeDate(rev.updatedAt)}
                            </span>
                          </div>
                        </div>
                      </Link>

                      <div className="flex items-center gap-2.5 self-start sm:self-center shrink-0">
                        <div className="text-left sm:text-right">
                          <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500">
                            {member.name}&apos;s Verdict
                          </p>
                          <p
                            className={`text-xs font-bold ${rev.verdict.accentText}`}
                          >
                            {rev.verdict.shortTag}
                          </p>
                        </div>
                        <div
                          className={`flex h-12 min-w-[58px] items-center justify-center rounded-xl px-3 text-base font-black tabular-nums shadow-md ${rev.verdict.scoreBgClass}`}
                        >
                          {formatScore(rev.score)}
                          <span className="text-[11px] font-bold opacity-75 ml-0.5">
                            /5
                          </span>
                        </div>
                        {isSelf && (
                          <button
                            type="button"
                            onClick={() =>
                              setCardModalData({
                                title: rev.title.title,
                                slug: rev.title.slug,
                                releaseYear: rev.title.releaseYear,
                                language: rev.title.language,
                                mediaType: rev.title.type,
                                posterUrl: rev.title.posterUrl,
                                score: rev.score,
                                isCriticCard: member.isCritic,
                                criticPublication: member.criticPublication,
                                externalReviewUrl: rev.externalReviewUrl,
                                reviewerLabel: member.isCritic
                                  ? `★ APPROVED CRITIC • ${member.criticPublication || member.name}`
                                  : `${member.name} • THE ROOM`,
                                quote: rev.comment?.trim() || null,
                              })
                            }
                            className="rounded-xl border border-white/10 bg-white/5 p-2.5 text-zinc-300 hover:border-yellow-400/50 hover:text-yellow-300 transition cursor-pointer"
                            title="Share My Verdict Card"
                          >
                            <ImageIcon className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {rev.comment && rev.comment.trim() && (
                      <p className="text-sm text-zinc-200 leading-relaxed whitespace-pre-line break-words">
                        {rev.comment.trim()}
                      </p>
                    )}

                    {member.isCritic && rev.externalReviewUrl && (
                      <div>
                        <a
                          href={rev.externalReviewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-purple-400/35 bg-purple-500/12 px-3 py-1.5 text-xs font-bold text-purple-200 hover:bg-purple-500/22 hover:border-purple-300/60 transition"
                        >
                          <span>
                            Read Full Review
                            {member.criticPublication
                              ? ` at ${member.criticPublication}`
                              : ""}
                          </span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {/* Followers / Following Connections Modal */}
      {connectionsTab && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setConnectionsTab(null)}
        >
          <div
            className="flex flex-col w-full max-w-lg max-h-[82vh] rounded-3xl border border-white/15 bg-[#10131d] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4 bg-[#141827]">
              <div className="inline-flex rounded-xl bg-white/5 p-1">
                <button
                  type="button"
                  onClick={() => loadConnections("followers")}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                    connectionsTab === "followers"
                      ? "bg-yellow-400 text-black"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  Followers ({followerCount})
                </button>
                <button
                  type="button"
                  onClick={() => loadConnections("following")}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                    connectionsTab === "following"
                      ? "bg-yellow-400 text-black"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  Following ({followingCount})
                </button>
              </div>
              <button
                type="button"
                onClick={() => setConnectionsTab(null)}
                className="rounded-xl border border-white/10 bg-white/5 p-2 text-zinc-300 hover:bg-white/15 hover:text-white transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {loadingConnections ? (
                <div className="py-12 flex justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-yellow-400" />
                </div>
              ) : connections.length === 0 ? (
                <div className="py-12 text-center text-sm text-zinc-400">
                  {connectionsTab === "followers"
                    ? "No followers yet."
                    : "Not following anyone yet."}
                </div>
              ) : (
                connections.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#090b12] px-4 py-3"
                  >
                    <Link
                      href={`/member/${u.id}`}
                      onClick={() => setConnectionsTab(null)}
                      className="flex items-center gap-3 min-w-0 group"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 text-xs font-black text-white uppercase">
                        {u.name.slice(0, 2)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white group-hover:text-yellow-300 transition truncate flex items-center gap-1.5">
                          <span className="truncate">{u.name}</span>
                          {u.isCritic ? (
                            <CriticBadge publication={u.criticPublication} />
                          ) : u.emailVerified ? (
                            <VerifiedBadge />
                          ) : null}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          {u.reviewCount}{" "}
                          {u.reviewCount === 1 ? "review" : "reviews"} in The
                          Room
                        </p>
                      </div>
                    </Link>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isSelf && connectionsTab === "followers" && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleRemoveFollower(u.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold text-zinc-300 hover:border-yellow-400/40 hover:text-white transition cursor-pointer"
                            title="Remove follower"
                          >
                            <UserMinus className="h-3 w-3" />
                            Remove
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmBlockTarget({ id: u.id, name: u.name })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500/20 transition cursor-pointer"
                            title={`Block ${u.name}`}
                          >
                            <ShieldBan className="h-3 w-3" />
                            Block
                          </button>
                        </>
                      )}

                      {isSelf && connectionsTab === "following" && (
                        <button
                          type="button"
                          onClick={() => handleUnfollowFromList(u.id)}
                          className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-zinc-300 hover:border-rose-400/40 hover:text-rose-200 transition cursor-pointer"
                        >
                          Unfollow
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Block Confirmation Modal */}
      {confirmBlockTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !togglingBlock && setConfirmBlockTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-rose-500/35 bg-[#10131d] p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-400">
                <ShieldBan className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-white">
                  Block {confirmBlockTarget.name}?
                </h3>
                <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                  They will be removed from your followers, prevented from
                  following you again, and their reviews in The Room will be
                  hidden for you. You can unblock them anytime in Account
                  Settings.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={togglingBlock}
                onClick={() => setConfirmBlockTarget(null)}
                className="flex-1 rounded-xl border border-white/15 bg-white/5 py-2.5 text-xs font-bold text-zinc-200 hover:bg-white/10 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={togglingBlock}
                onClick={handleConfirmBlock}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 py-2.5 text-xs font-black text-white hover:bg-rose-500 disabled:opacity-50 transition cursor-pointer"
              >
                {togglingBlock && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                Yes, Block User
              </button>
            </div>
          </div>
        </div>
      )}

      {cardModalData && (
        <ShareVerdictCardModal
          data={cardModalData}
          onClose={() => setCardModalData(null)}
        />
      )}
    </div>
  );
}
