"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  Search,
  ChevronLeft,
  ChevronRight,
  Code2,
  Copy,
  FileText,
  BookOpen,
} from "lucide-react";
import { formatScore, getVerdict } from "@/lib/scoring";
import type {
  MemberPublicProfileDTO,
  MemberPublicReviewDTO,
} from "@/lib/memberProfile";
import { useAuth } from "./AuthProvider";
import { tierStripeClass, formatRelativeDate } from "./RoomReviewCard";
import { CriticBadge, VerifiedBadge } from "./VerifiedBadge";
import { getPublicationSlugForName, withCriticReferralUtm } from "@/lib/critics";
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
  serverPaginated = false,
  initialTotal,
  initialTotalPages,
}: {
  member: MemberPublicProfileDTO;
  serverPaginated?: boolean;
  initialTotal?: number;
  initialTotalPages?: number;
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
  const [searchQuery, setSearchQuery] = useState("");
  const [tierFilter, setTierFilter] = useState<
    "ALL" | "4.0+" | "3.5+" | "3.0+" | "2.0+" | "BELOW_2"
  >("ALL");
  const [sortBy, setSortBy] = useState<
    "release_newest" | "release_oldest" | "newest" | "highest" | "lowest" | "az"
  >("release_newest");
  const [writtenOnly, setWrittenOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [serverReviews, setServerReviews] = useState<MemberPublicReviewDTO[]>(
    member.reviews
  );
  const [serverTotal, setServerTotal] = useState<number>(
    initialTotal ?? member.reviewCount
  );
  const [serverTotalPages, setServerTotalPages] = useState<number>(
    initialTotalPages ?? Math.max(1, Math.ceil(member.reviewCount / 24))
  );
  const [loadingPage, setLoadingPage] = useState(false);
  const isFirstServerRender = useRef(true);
  const feedTopRef = useRef<HTMLDivElement | null>(null);
  const [showEmbedModal, setShowEmbedModal] = useState(false);
  const [embedTheme, setEmbedTheme] = useState<"dark" | "light">("dark");
  const [embedFormat, setEmbedFormat] = useState<"html" | "markdown">("html");
  const [copiedEmbed, setCopiedEmbed] = useState(false);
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
  const [readerReview, setReaderReview] =
    useState<MemberPublicReviewDTO | null>(null);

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

  const PAGE_SIZE = 24;

  useEffect(() => {
    if (!serverPaginated) return;
    const t = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 250);
    return () => clearTimeout(t);
  }, [serverPaginated, searchQuery]);

  useEffect(() => {
    if (!serverPaginated) return;
    if (isFirstServerRender.current) {
      isFirstServerRender.current = false;
      return;
    }

    const controller = new AbortController();
    setLoadingPage(true);

    const qs = new URLSearchParams({
      page: String(page),
      limit: String(PAGE_SIZE),
      tab,
      tier: tierFilter,
      sort: sortBy,
      writtenOnly: String(writtenOnly),
    });
    if (debouncedSearch) qs.set("q", debouncedSearch);

    fetch(`/api/members/${member.id}/reviews?${qs.toString()}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        setServerReviews(data.items ?? []);
        setServerTotal(data.total ?? 0);
        setServerTotalPages(data.totalPages ?? 1);
      })
      .catch(() => {})
      .finally(() => setLoadingPage(false));

    return () => controller.abort();
  }, [
    serverPaginated,
    member.id,
    page,
    tab,
    tierFilter,
    sortBy,
    writtenOnly,
    debouncedSearch,
  ]);

  const filtered = useMemo(() => {
    if (serverPaginated) return serverReviews;
    const q = searchQuery.trim().toLowerCase();
    const matched = member.reviews.filter((r) => {
      if (tab !== "ALL" && r.title.type !== tab) return false;
      if (q && !r.title.title.toLowerCase().includes(q)) return false;
      if (writtenOnly) {
        const hasComment = Boolean(r.comment && r.comment.trim().length > 0);
        const hasLink = Boolean(r.externalReviewUrl);
        if (!hasComment && !hasLink) return false;
      }
      if (tierFilter === "4.0+" && r.score < 4) return false;
      if (tierFilter === "3.5+" && (r.score < 3.5 || r.score >= 4)) return false;
      if (tierFilter === "3.0+" && (r.score < 3 || r.score >= 3.5)) return false;
      if (tierFilter === "2.0+" && (r.score < 2 || r.score >= 3)) return false;
      if (tierFilter === "BELOW_2" && r.score >= 2) return false;
      return true;
    });

    const getReleaseTs = (r: MemberPublicReviewDTO) => {
      if (r.title.releaseDate) {
        const parsed = Date.parse(`${r.title.releaseDate}T00:00:00Z`);
        if (!Number.isNaN(parsed)) return parsed;
      }
      return Date.UTC(r.title.releaseYear, 0, 1);
    };

    const sorted = [...matched];
    if (sortBy === "release_newest") {
      sorted.sort((a, b) => {
        const diff = getReleaseTs(b) - getReleaseTs(a);
        if (diff !== 0) return diff;
        return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
      });
    } else if (sortBy === "release_oldest") {
      sorted.sort((a, b) => {
        const diff = getReleaseTs(a) - getReleaseTs(b);
        if (diff !== 0) return diff;
        return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
      });
    } else if (sortBy === "highest") {
      sorted.sort((a, b) =>
        b.score !== a.score
          ? b.score - a.score
          : getReleaseTs(b) - getReleaseTs(a)
      );
    } else if (sortBy === "lowest") {
      sorted.sort((a, b) =>
        a.score !== b.score
          ? a.score - b.score
          : getReleaseTs(b) - getReleaseTs(a)
      );
    } else if (sortBy === "az") {
      sorted.sort((a, b) => a.title.title.localeCompare(b.title.title));
    } else {
      sorted.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    }
    return sorted;
  }, [serverPaginated, serverReviews, member.reviews, tab, searchQuery, writtenOnly, tierFilter, sortBy]);

  const totalMatchingCount = serverPaginated ? serverTotal : filtered.length;
  const totalPages = serverPaginated
    ? serverTotalPages
    : Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStartIndex = (safePage - 1) * PAGE_SIZE;
  const paginatedReviews = serverPaginated
    ? serverReviews
    : filtered.slice(pageStartIndex, pageStartIndex + PAGE_SIZE);

  const goToPage = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    setPage(clamped);
    feedTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const embedBaseUrl = "https://thecinemontage.com";
  const embedProfileUrl = `${embedBaseUrl}/member/${member.id}`;
  const embedSvgPath = `/api/critics/${member.id}/badge.svg${
    embedTheme === "light" ? "?theme=light" : ""
  }`;
  const embedSvgFullUrl = `${embedBaseUrl}${embedSvgPath}`;
  const embedCode =
    embedFormat === "html"
      ? `<a href="${embedProfileUrl}" target="_blank" rel="noopener noreferrer"><img src="${embedSvgFullUrl}" alt="${member.name} — Approved Critic on theCineMontage" width="340" height="88" style="border:0;max-width:100%;height:auto;" /></a>`
      : `[![${member.name} — Approved Critic on theCineMontage](${embedSvgFullUrl})](${embedProfileUrl})`;

  const handleCopyEmbed = async () => {
    try {
      await navigator.clipboard.writeText(embedCode);
      setCopiedEmbed(true);
      setTimeout(() => setCopiedEmbed(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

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
    if (!connectionsTab && !confirmBlockTarget && !showEmbedModal && !readerReview) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setConfirmBlockTarget(null);
        setConnectionsTab(null);
        setShowEmbedModal(false);
        setReaderReview(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [connectionsTab, confirmBlockTarget, showEmbedModal, readerReview]);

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
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 pt-24 md:pt-32 pb-20 space-y-8">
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

                {member.isCritic && member.criticPublication && (() => {
                  const pubSlug = getPublicationSlugForName(member.criticPublication);
                  return pubSlug ? (
                    <Link
                      href={`/publication/${pubSlug}`}
                      className="rounded-full border border-purple-400/35 bg-purple-500/12 px-2.5 py-0.5 text-[10px] font-bold text-purple-100 hover:border-yellow-400/60 hover:text-yellow-200 transition"
                      title={`View ${member.criticPublication} Publication Hub`}
                    >
                      {member.criticPublication} →
                    </Link>
                  ) : (
                    <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[10px] font-bold text-zinc-200">
                      {member.criticPublication}
                    </span>
                  );
                })()}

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

              {/* Approved Critic Official Links (Website, YouTube, Letterboxd, etc.) */}
              {member.isCritic && member.criticLinks && member.criticLinks.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {member.criticLinks.map((link) => {
                    const isYouTube = link.label === "YouTube";
                    return (
                      <a
                        key={link.url}
                        href={withCriticReferralUtm(link.url)}
                        target="_blank"
                        rel="noopener"
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                          isYouTube
                            ? "border-rose-400/35 bg-rose-500/12 text-rose-200 hover:bg-rose-500/22 hover:border-rose-300/60"
                            : "border-purple-400/30 bg-purple-500/10 text-purple-200 hover:bg-purple-500/20 hover:border-purple-300/55"
                        }`}
                      >
                        <span>{link.label}</span>
                        <ExternalLink className="h-3 w-3 shrink-0 opacity-80" />
                      </a>
                    );
                  })}
                </div>
              )}

              {member.isCritic && member.criticBio && (
                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed max-w-2xl pt-1.5 whitespace-pre-line break-words">
                  {member.criticBio}
                </p>
              )}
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

            {member.isCritic && (
              <button
                type="button"
                onClick={() => setShowEmbedModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-purple-400/35 bg-purple-500/15 px-3.5 py-2.5 text-xs font-extrabold text-purple-200 hover:bg-purple-500/25 hover:text-white transition cursor-pointer"
                title="Embed live Critic Badge on your website or newsletter"
              >
                <Code2 className="h-3.5 w-3.5" />
                Embed Badge
              </button>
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
              {member.isCritic ? "Total Verdicts" : "Total Reviews"}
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
          {/* Filter, Search & Sort Toolbar */}
          <div
            ref={feedTopRef}
            className="space-y-3 border-b border-white/10 pb-4 scroll-mt-24"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#10131d] p-1 self-start">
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
                      onClick={() => {
                        setTab(item.id);
                        setPage(1);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-extrabold transition cursor-pointer ${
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

              <div className="relative flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder={`Search ${member.name}'s verdicts...`}
                  className="w-full rounded-xl border border-white/10 bg-[#10131d] pl-8 pr-8 py-2 text-xs text-white placeholder-zinc-500 focus:border-yellow-400/60 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setPage(1);
                    }}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={tierFilter}
                  onChange={(e) => {
                    setTierFilter(
                      e.target.value as
                        | "ALL"
                        | "4.0+"
                        | "3.5+"
                        | "3.0+"
                        | "2.0+"
                        | "BELOW_2"
                    );
                    setPage(1);
                  }}
                  aria-label="Filter by verdict tier"
                  className="rounded-xl border border-white/10 bg-[#10131d] px-3 py-1.5 text-xs font-bold text-zinc-200 focus:border-yellow-400/60 focus:outline-none cursor-pointer"
                >
                  <option value="ALL">All Verdict Tiers</option>
                  <option value="4.0+">4.0+ · Must-Watch / IMAX</option>
                  <option value="3.5+">3.5+ · Big Screen</option>
                  <option value="3.0+">3.0+ · Theater or Couch</option>
                  <option value="2.0+">2.0+ · Couch Night</option>
                  <option value="BELOW_2">Below 2.0 · Hard Pass</option>
                </select>

                <select
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(
                      e.target.value as
                        | "release_newest"
                        | "release_oldest"
                        | "newest"
                        | "highest"
                        | "lowest"
                        | "az"
                    );
                    setPage(1);
                  }}
                  aria-label="Sort verdicts"
                  className="rounded-xl border border-white/10 bg-[#10131d] px-3 py-1.5 text-xs font-bold text-zinc-200 focus:border-yellow-400/60 focus:outline-none cursor-pointer"
                >
                  <option value="release_newest">Release Date (Newest)</option>
                  <option value="release_oldest">Release Date (Oldest)</option>
                  <option value="newest">Newest Reviewed</option>
                  <option value="highest">Highest Score</option>
                  <option value="lowest">Lowest Score</option>
                  <option value="az">Title (A–Z)</option>
                </select>

                <button
                  type="button"
                  onClick={() => {
                    setWrittenOnly((v) => !v);
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    writtenOnly
                      ? "border-purple-400/50 bg-purple-500/20 text-purple-200"
                      : "border-white/10 bg-[#10131d] text-zinc-400 hover:text-white"
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  Written / Linked Only
                </button>
              </div>

              {totalMatchingCount > 0 && (
                <p className="text-[11px] font-semibold text-zinc-500 tabular-nums">
                  Showing {pageStartIndex + 1}–
                  {Math.min(pageStartIndex + PAGE_SIZE, totalMatchingCount)} of{" "}
                  <strong className="text-zinc-300">{totalMatchingCount}</strong>{" "}
                  {member.isCritic ? "verdicts" : "reviews"}
                  {loadingPage ? " · Loading…" : ""}
                </p>
              )}
            </div>
          </div>

          {/* Member Review Feed */}
          {totalMatchingCount === 0 && !loadingPage ? (
            <div className="rounded-2xl border border-white/10 bg-[#10131d]/70 p-12 text-center space-y-2">
              <p className="text-base font-bold text-white">
                No matching verdicts found
              </p>
              <p className="text-sm text-zinc-400">
                Try clearing your search or tier filters to browse all of{" "}
                {member.name}&apos;s ratings.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {paginatedReviews.map((rev) => (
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
                            {rev.title.isUpcoming ? (
                              <>
                                <span className="inline-flex items-center gap-1 rounded border border-amber-400/35 bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                                  Coming Soon
                                </span>
                                <span>•</span>
                              </>
                            ) : rev.title.hasFoundersCut !== false ? (
                              <>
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
                              </>
                            ) : null}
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

                    {(() => {
                      const trimmedComment = rev.comment?.trim() ?? "";
                      const isLongReview =
                        trimmedComment.length > 320 ||
                        trimmedComment.split("\n").length > 4;
                      const showActions =
                        isLongReview ||
                        Boolean(member.isCritic && rev.externalReviewUrl);

                      return (
                        <>
                          {trimmedComment && (
                            <p
                              className={`text-sm text-zinc-200 leading-relaxed whitespace-pre-line break-words ${
                                isLongReview ? "line-clamp-4" : ""
                              }`}
                            >
                              {trimmedComment}
                            </p>
                          )}

                          {showActions && (
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              {isLongReview && (
                                <button
                                  type="button"
                                  onClick={() => setReaderReview(rev)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-yellow-400/35 bg-yellow-400/10 px-3 py-1.5 text-xs font-extrabold text-yellow-300 hover:bg-yellow-400/20 hover:border-yellow-300/60 transition cursor-pointer"
                                >
                                  <BookOpen className="h-3.5 w-3.5 shrink-0" />
                                  Read Full Review
                                </button>
                              )}

                              {member.isCritic && rev.externalReviewUrl && (
                                <a
                                  href={withCriticReferralUtm(rev.externalReviewUrl)}
                                  target="_blank"
                                  rel="noopener"
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-purple-400/35 bg-purple-500/12 px-3 py-1.5 text-xs font-bold text-purple-200 hover:bg-purple-500/22 hover:border-purple-300/60 transition"
                                >
                                  <span>
                                    Read Original
                                    {member.criticPublication
                                      ? ` at ${member.criticPublication}`
                                      : ""}
                                  </span>
                                  <ExternalLink className="h-3 w-3 shrink-0" />
                                </a>
                              )}
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </article>
              ))}

              {/* Pagination Controls */}
              {totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => goToPage(safePage - 1)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-zinc-200 hover:border-yellow-400/50 hover:text-white disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Previous
                  </button>

                  <div className="flex items-center gap-1.5">
                    {Array.from({ length: totalPages }, (_, idx) => idx + 1)
                      .filter(
                        (p) =>
                          p === 1 ||
                          p === totalPages ||
                          Math.abs(p - safePage) <= 1
                      )
                      .reduce<Array<number | "ellipsis">>((acc, p, idx, arr) => {
                        if (idx > 0 && p - arr[idx - 1] > 1) {
                          acc.push("ellipsis");
                        }
                        acc.push(p);
                        return acc;
                      }, [])
                      .map((entry, idx) =>
                        entry === "ellipsis" ? (
                          <span
                            key={`e-${idx}`}
                            className="px-1.5 text-xs text-zinc-500"
                          >
                            …
                          </span>
                        ) : (
                          <button
                            key={entry}
                            type="button"
                            onClick={() => goToPage(entry)}
                            className={`h-8 min-w-[32px] rounded-lg px-2 text-xs font-black tabular-nums transition cursor-pointer ${
                              entry === safePage
                                ? "bg-yellow-400 text-black"
                                : "border border-white/10 bg-white/5 text-zinc-300 hover:border-white/25 hover:text-white"
                            }`}
                          >
                            {entry}
                          </button>
                        )
                      )}
                  </div>

                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => goToPage(safePage + 1)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-zinc-200 hover:border-yellow-400/50 hover:text-white disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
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

      {/* Embeddable Critic Badge Modal */}
      {showEmbedModal && member.isCritic && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowEmbedModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-3xl border border-purple-400/35 bg-[#10131d] p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-purple-300">
                  Live Auto-Updating Badge
                </p>
                <h3 className="mt-0.5 text-lg font-black text-white">
                  Embed {member.name}&apos;s Critic Badge
                </h3>
                <p className="mt-1 text-xs text-zinc-400">
                  Paste onto your website sidebar, WordPress footer, or Substack
                  bio. Verdict counts &amp; average score update automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowEmbedModal(false)}
                className="rounded-xl border border-white/10 bg-white/5 p-2 text-zinc-300 hover:bg-white/15 hover:text-white transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Live Badge Preview */}
            <div
              className={`flex items-center justify-center rounded-2xl border p-6 ${
                embedTheme === "light"
                  ? "border-zinc-200 bg-zinc-100"
                  : "border-white/10 bg-[#07080d]"
              }`}
            >
              <img
                src={embedSvgPath}
                alt={`${member.name} — Approved Critic on theCineMontage`}
                width={340}
                height={88}
                className="max-w-full h-auto"
              />
            </div>

            {/* Theme + Format Switches */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl border border-white/10 bg-white/5 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setEmbedTheme("dark")}
                  className={`rounded-lg px-3 py-1 font-bold transition cursor-pointer ${
                    embedTheme === "dark"
                      ? "bg-purple-500 text-white"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  Dark Badge
                </button>
                <button
                  type="button"
                  onClick={() => setEmbedTheme("light")}
                  className={`rounded-lg px-3 py-1 font-bold transition cursor-pointer ${
                    embedTheme === "light"
                      ? "bg-purple-500 text-white"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  Light Badge
                </button>
              </div>

              <div className="inline-flex rounded-xl border border-white/10 bg-white/5 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setEmbedFormat("html")}
                  className={`rounded-lg px-3 py-1 font-bold transition cursor-pointer ${
                    embedFormat === "html"
                      ? "bg-yellow-400 text-black"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  HTML
                </button>
                <button
                  type="button"
                  onClick={() => setEmbedFormat("markdown")}
                  className={`rounded-lg px-3 py-1 font-bold transition cursor-pointer ${
                    embedFormat === "markdown"
                      ? "bg-yellow-400 text-black"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  Markdown
                </button>
              </div>
            </div>

            {/* Code Snippet Box */}
            <div className="space-y-2">
              <pre className="overflow-x-auto rounded-xl border border-white/10 bg-[#080a10] p-3 text-[11px] text-zinc-300 font-mono whitespace-pre-wrap break-all">
                {embedCode}
              </pre>
              <button
                type="button"
                onClick={handleCopyEmbed}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-yellow-400 px-4 py-2.5 text-xs font-black text-black hover:bg-yellow-300 transition cursor-pointer"
              >
                {copiedEmbed ? (
                  <>
                    <Check className="h-4 w-4" />
                    Embed Code Copied!
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Copy {embedFormat === "html" ? "HTML" : "Markdown"} Embed Code
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Review Reader Modal (Option B — clean distraction-free reading for long essays) */}
      {readerReview && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="profile-reader-title"
          onClick={() => setReaderReview(null)}
        >
          <div
            className="flex flex-col w-full max-w-2xl max-h-[86vh] overflow-hidden rounded-3xl border border-white/15 bg-[#10131d] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-white/10 bg-[#141827] px-5 sm:px-6 py-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <Link
                  href={`/title/${readerReview.title.slug}`}
                  onClick={() => setReaderReview(null)}
                  className="h-16 w-11 shrink-0 overflow-hidden rounded-lg border border-white/15 bg-[#08090d]"
                >
                  <img
                    src={readerReview.title.posterUrl}
                    alt={readerReview.title.title}
                    className="h-full w-full object-cover"
                  />
                </Link>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    <span className="text-yellow-300">
                      {readerReview.title.type === "TV_SERIES"
                        ? "TV Series"
                        : "Movie"}
                    </span>
                    <span>•</span>
                    <span>{readerReview.title.releaseYear}</span>
                    <span>•</span>
                    <span>Reviewed {formatRelativeDate(readerReview.updatedAt)}</span>
                  </div>
                  <Link
                    id="profile-reader-title"
                    href={`/title/${readerReview.title.slug}`}
                    onClick={() => setReaderReview(null)}
                    className="block text-base sm:text-lg font-black text-white hover:text-yellow-300 transition truncate"
                  >
                    {readerReview.title.title}
                  </Link>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-black tabular-nums ${readerReview.verdict.scoreBgClass}`}
                    >
                      {formatScore(readerReview.score)}/5
                    </span>
                    <span className={`font-bold ${readerReview.verdict.accentText}`}>
                      {readerReview.verdict.message}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setReaderReview(null)}
                aria-label="Close review reader"
                className="shrink-0 rounded-xl border border-white/10 bg-white/5 p-2 text-zinc-300 hover:bg-white/15 hover:text-white transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Full Essay Body */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                <span className="font-extrabold text-white">{member.name}</span>
                {member.isCritic && (
                  <CriticBadge
                    variant="pill"
                    publication={member.criticPublication}
                  />
                )}
              </div>

              <p className="text-sm sm:text-[15px] text-zinc-200 leading-7 whitespace-pre-line break-words">
                {readerReview.comment?.trim()}
              </p>
            </div>

            {/* Modal Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/10 bg-[#0d1019] px-5 sm:px-6 py-3.5">
              <Link
                href={`/title/${readerReview.title.slug}`}
                onClick={() => setReaderReview(null)}
                className="inline-flex items-center gap-1.5 rounded-full bg-yellow-400 px-4 py-2 text-xs font-black text-black hover:bg-yellow-300 transition"
              >
                View Full Title Page →
              </Link>

              <div className="flex items-center gap-2">
                {member.isCritic && readerReview.externalReviewUrl && (
                  <a
                    href={withCriticReferralUtm(readerReview.externalReviewUrl)}
                    target="_blank"
                    rel="noopener"
                    className="inline-flex items-center gap-1.5 rounded-full border border-purple-400/35 bg-purple-500/15 px-3.5 py-2 text-xs font-bold text-purple-200 hover:bg-purple-500/25 transition"
                  >
                    <span>
                      Read Original
                      {member.criticPublication
                        ? ` at ${member.criticPublication}`
                        : ""}
                    </span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setReaderReview(null)}
                  className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-zinc-200 hover:bg-white/15 transition cursor-pointer"
                >
                  Close
                </button>
              </div>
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
