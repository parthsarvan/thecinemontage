"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Award,
  Users,
  Calendar,
  Clock,
  Globe,
  Lock,
  Trash2,
  CheckCircle2,
  Loader2,
  Info,
  DollarSign,
  TrendingUp,
  BadgeCheck,
  Heart,
  Share2,
  Check,
  Bell,
  BellRing,
  CalendarClock,
  Tv,
  Ticket,
  ExternalLink,
  X,
  ChevronLeft,
  ChevronRight,
  Plus,
  Pencil,
  Eye,
  Image as ImageIcon,
  Clapperboard,
  Building2,
  Layers,
  Sparkles,
  Star,
} from "lucide-react";
import type { PublicTitleDTO, RoomReviewDTO } from "@/lib/serializers";
import { getDisplayWatchProviders, isMovieInTheatersNow } from "@/lib/feed";
import {
  buildTicketLinks,
  resolveClientTicketRegion,
  type TicketRegionCode,
} from "@/lib/ticketLinks";
import { formatScore, getVerdict, isCatalogClassicMovie } from "@/lib/scoring";
import { countAiredSeasons, isSeasonUpcoming } from "@/lib/seasons";
import { useAuth, type WatchVenue } from "./AuthProvider";
import { SteppedScorePicker } from "./SteppedScorePicker";
import { PosterCard } from "./PosterCard";
import { SeasonsGuideSection } from "./SeasonsGuideSection";
import { CinemaTrailerPlayer } from "./CinemaTrailerPlayer";
import { FoundersCutReviewCard } from "./FoundersCutReviewCard";
import { RoomReviewCard } from "./RoomReviewCard";
import { CastCarouselWithProfile } from "./CastCarouselWithProfile";
import {
  ShareVerdictCardModal,
  type VerdictCardData,
} from "./ShareVerdictCardModal";

interface TitleDetailClientProps {
  initialTitle: PublicTitleDTO;
  initialReviews: RoomReviewDTO[];
  similarTitles: PublicTitleDTO[];
  initialInWatchlist: boolean;
  initialIsNotifying?: boolean;
  initialTicketRegion?: TicketRegionCode | null;
}

function formatReleaseFull(releaseDate: string | null, year: number): string {
  if (!releaseDate) return String(year);
  const parsed = new Date(`${releaseDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return String(year);
  return parsed.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function getDaysUntil(releaseDate: string | null): number | null {
  if (!releaseDate) return null;
  const target = Date.parse(`${releaseDate}T00:00:00Z`);
  if (Number.isNaN(target)) return null;
  return Math.ceil((target - Date.now()) / (24 * 60 * 60 * 1000));
}

function formatUsd(amount: number | null): string {
  if (!amount || amount <= 0) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function TitleDetailClient({
  initialTitle,
  initialReviews,
  similarTitles,
  initialInWatchlist,
  initialIsNotifying = false,
  initialTicketRegion = null,
}: TitleDetailClientProps) {
  const router = useRouter();
  const {
    user,
    openAuthModal,
    libraryLoaded,
    watchlistIds,
    notifyingIds,
    followingIds,
    blockedIds,
    diaryByTitleId,
    toggleWatchlist,
    toggleNotify,
    logDiaryEntry,
    removeDiaryEntry,
  } = useAuth();
  const [title, setTitle] = useState<PublicTitleDTO>(initialTitle);
  const [reviews, setReviews] = useState<RoomReviewDTO[]>(initialReviews);
  const roomCarouselRef = useRef<HTMLDivElement | null>(null);
  const [showRateModal, setShowRateModal] = useState(false);
  const [showAllReviewsModal, setShowAllReviewsModal] = useState(false);
  const [expandedRoomReview, setExpandedRoomReview] =
    useState<RoomReviewDTO | null>(null);
  const [showDiaryPicker, setShowDiaryPicker] = useState(false);
  const [savingDiary, setSavingDiary] = useState(false);
  const [verdictCardState, setVerdictCardState] = useState<{
    primary: VerdictCardData;
    alternate?: VerdictCardData | null;
  } | null>(null);
  const [localInWatchlist, setLocalInWatchlist] =
    useState<boolean>(initialInWatchlist);
  const [togglingWatchlist, setTogglingWatchlist] = useState(false);
  const [localIsNotifying, setLocalIsNotifying] =
    useState<boolean>(initialIsNotifying);
  const [notifyCount, setNotifyCount] = useState<number>(
    initialTitle.notifyCount ?? 0
  );
  const [togglingNotify, setTogglingNotify] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const inWatchlist = user
    ? libraryLoaded
      ? watchlistIds.has(title.id)
      : localInWatchlist
    : false;
  const isNotifying = user
    ? libraryLoaded
      ? notifyingIds.has(title.id)
      : localIsNotifying
    : false;

  const airedSeasonsDesc = React.useMemo(() => {
    if (title.type !== "TV_SERIES") return [];
    return (title.seasons ?? [])
      .filter((s) => !isSeasonUpcoming(s.airDate))
      .sort((a, b) => b.seasonNumber - a.seasonNumber);
  }, [title.type, title.seasons]);

  const allSeasonsDesc = React.useMemo(() => {
    if (title.type !== "TV_SERIES") return [];
    return [...(title.seasons ?? [])].sort(
      (a, b) => b.seasonNumber - a.seasonNumber
    );
  }, [title.type, title.seasons]);

  // Approved Critics can review upcoming press-screened seasons early too
  const reviewableSeasonsDesc = user?.isCritic ? allSeasonsDesc : airedSeasonsDesc;

  const isMultiSeasonSeries =
    title.type === "TV_SERIES" && countAiredSeasons(title.seasons ?? []) > 1;
  const hasMultipleReviewableSeasons =
    title.type === "TV_SERIES" && reviewableSeasonsDesc.length > 1;
  const latestAiredSeasonNumber =
    isMultiSeasonSeries && airedSeasonsDesc.length > 0
      ? airedSeasonsDesc[0].seasonNumber
      : hasMultipleReviewableSeasons && reviewableSeasonsDesc.length > 0
        ? reviewableSeasonsDesc[0].seasonNumber
        : 0;

  // Which season is currently being filtered in Approved Critics / The Room (null = All)
  const [activeSeasonFilter, setActiveSeasonFilter] = useState<number | null>(null);
  // Which season is selected inside the Rate / Post Review modal (defaults to latest aired season!)
  const [selectedReviewSeason, setSelectedReviewSeason] = useState<number>(
    latestAiredSeasonNumber
  );

  const userReviewsForTitle = user
    ? reviews.filter((r) => r.userId === user.userId)
    : [];

  const existingReviewForSelectedSeason = user
    ? userReviewsForTitle.find(
        (r) =>
          r.seasonNumber ===
          (hasMultipleReviewableSeasons ? selectedReviewSeason : 0)
      ) ?? null
    : null;

  const existingUserReview =
    existingReviewForSelectedSeason ?? userReviewsForTitle[0] ?? null;

  const [score, setScore] = useState<number>(
    existingReviewForSelectedSeason?.score ?? 3.5
  );
  const [comment, setComment] = useState<string>(
    existingReviewForSelectedSeason?.comment ?? ""
  );
  const [externalReviewUrl, setExternalReviewUrl] = useState<string>(
    existingReviewForSelectedSeason?.externalReviewUrl ?? ""
  );
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const formatSeasonLabel = (seasonNum: number): string =>
    seasonNum > 0 ? `Season ${seasonNum}` : "Overall Series";

  const openRateModalForSeason = (targetSeason?: number) => {
    setError(null);
    setFeedback(null);
    const resolvedSeason = hasMultipleReviewableSeasons
      ? targetSeason !== undefined
        ? targetSeason
        : activeSeasonFilter !== null
          ? activeSeasonFilter
          : latestAiredSeasonNumber
      : 0;
    setSelectedReviewSeason(resolvedSeason);
    const match = user
      ? reviews.find(
          (r) => r.userId === user.userId && r.seasonNumber === resolvedSeason
        ) ?? null
      : null;
    setScore(match?.score ?? 3.5);
    setComment(match?.comment ?? "");
    setExternalReviewUrl(match?.externalReviewUrl ?? "");
    setShowRateModal(true);
  };

  const handleSelectModalSeason = (seasonNum: number) => {
    setSelectedReviewSeason(seasonNum);
    setError(null);
    const match = user
      ? reviews.find(
          (r) => r.userId === user.userId && r.seasonNumber === seasonNum
        ) ?? null
      : null;
    setScore(match?.score ?? 3.5);
    setComment(match?.comment ?? "");
    setExternalReviewUrl(match?.externalReviewUrl ?? "");
  };

  // Sync local editor when user signs in or switches season while modal is open
  React.useEffect(() => {
    if (existingReviewForSelectedSeason) {
      setScore(existingReviewForSelectedSeason.score);
      setComment(existingReviewForSelectedSeason.comment ?? "");
      setExternalReviewUrl(existingReviewForSelectedSeason.externalReviewUrl ?? "");
    }
  }, [existingReviewForSelectedSeason?.id]);

  React.useEffect(() => {
    setLocalInWatchlist(watchlistIds.has(title.id));
  }, [watchlistIds, title.id]);

  React.useEffect(() => {
    setLocalIsNotifying(notifyingIds.has(title.id));
  }, [notifyingIds, title.id]);

  React.useEffect(() => {
    if (!showConfirmModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) {
        setShowConfirmModal(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showConfirmModal, saving]);

  const handleToggleNotify = async () => {
    setTogglingNotify(true);
    try {
      const result = await toggleNotify(title.id);
      if (result) {
        setLocalIsNotifying(result.interested);
        setNotifyCount(result.notifyCount);
      }
    } finally {
      setTogglingNotify(false);
    }
  };

  const handleToggleWatchlist = async () => {
    setTogglingWatchlist(true);
    try {
      const result = await toggleWatchlist(title.id);
      if (result !== null) {
        setLocalInWatchlist(result);
      }
    } finally {
      setTogglingWatchlist(false);
    }
  };

  const handleShare = async () => {
    const shareUrl = window.location.href;
    const shareText = `Check out the review for "${title.title}" on theCineMontage — see The Founder's Cut, Approved Critics & The Room verdict!`;

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `${title.title} — theCineMontage`,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {
        // user cancelled or unsupported — fall back to clipboard copy
      }
    }

    try {
      await navigator.clipboard.writeText(`${shareText} ${shareUrl}`);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2500);
    } catch {
      // ignore
    }
  };

  const handleRequestSaveReview = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setShowConfirmModal(true);
  };

  const handleConfirmSaveReview = async () => {
    setSaving(true);
    setError(null);
    setFeedback(null);

    try {
      const targetSeason = hasMultipleReviewableSeasons ? selectedReviewSeason : 0;
      const res = await fetch(`/api/titles/${title.slug}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          score,
          comment,
          seasonNumber: targetSeason,
          ...(user?.isCritic ? { externalReviewUrl } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not submit your review.");
        setShowConfirmModal(false);
        return;
      }

      setTitle(data.title);
      setReviews((prev) => {
        const withoutSame = prev.filter((r) => r.id !== data.review.id);
        return [data.review, ...withoutSame];
      });
      setShowConfirmModal(false);
      setShowRateModal(false);
      const seasonSuffix = hasMultipleReviewableSeasons
        ? ` (${formatSeasonLabel(targetSeason)})`
        : "";
      setFeedback(
        existingReviewForSelectedSeason
          ? `Your review${seasonSuffix} has been updated.`
          : `Thanks! Your score${seasonSuffix} is now live.`
      );
      router.refresh();
    } catch {
      setError("Network error while saving review.");
      setShowConfirmModal(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteReview = async (reviewId?: string) => {
    setDeleting(true);
    setError(null);
    setFeedback(null);
    try {
      const targetId = reviewId ?? existingReviewForSelectedSeason?.id;
      const url = targetId
        ? `/api/titles/${title.slug}/reviews?reviewId=${encodeURIComponent(targetId)}`
        : `/api/titles/${title.slug}/reviews`;
      const res = await fetch(url, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not delete review.");
        return;
      }
      setTitle(data.title);
      if (targetId) {
        setReviews((prev) => prev.filter((r) => r.id !== targetId));
      } else if (user) {
        setReviews((prev) => prev.filter((r) => r.userId !== user.userId));
      }
      if (!reviewId || targetId === existingReviewForSelectedSeason?.id) {
        setComment("");
        setExternalReviewUrl("");
        setScore(3.5);
        setShowRateModal(false);
      }
      setFeedback("Review removed.");
      router.refresh();
    } catch {
      setError("Network error while deleting review.");
    } finally {
      setDeleting(false);
    }
  };

  const scrollRoomCarousel = (direction: "left" | "right") => {
    if (!roomCarouselRef.current) return;
    const offset = direction === "left" ? -360 : 360;
    roomCarouselRef.current.scrollBy({ left: offset, behavior: "smooth" });
  };

  const scrollToReviews = () => {
    const el = document.getElementById("verdicts-hub");
    if (!el) return;
    const navbarOffset = 88;
    const targetY = Math.max(
      0,
      el.getBoundingClientRect().top + window.scrollY - navbarOffset
    );
    window.scrollTo({ top: targetY, behavior: "smooth" });
  };

  useEffect(() => {
    if (!showRateModal && !showAllReviewsModal && !expandedRoomReview) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !showConfirmModal) {
        setExpandedRoomReview(null);
        setShowAllReviewsModal(false);
        setShowRateModal(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showRateModal, showAllReviewsModal, expandedRoomReview, showConfirmModal]);

  const diaryEntry = user ? diaryByTitleId[title.id] : undefined;

  // Filter out reviews from blocked users & bubble followed reviewers to the front
  const sortedReviews = [...reviews]
    .filter((r) => !blockedIds.has(r.userId))
    .sort((a, b) => {
    const aMine = user?.userId === a.userId ? 2 : followingIds.has(a.userId) ? 1 : 0;
    const bMine = user?.userId === b.userId ? 2 : followingIds.has(b.userId) ? 1 : 0;
    if (aMine !== bMine) return bMine - aMine;
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  });

  const filteredReviews =
    isMultiSeasonSeries && activeSeasonFilter !== null
      ? sortedReviews.filter((r) => r.seasonNumber === activeSeasonFilter)
      : sortedReviews;

  const criticReviews = filteredReviews.filter((r) => r.userIsCritic);
  const audienceReviews = filteredReviews.filter((r) => !r.userIsCritic);

  const handleLogDiary = async (venue: WatchVenue) => {
    setSavingDiary(true);
    try {
      await logDiaryEntry(title.id, venue);
      setShowDiaryPicker(false);
    } finally {
      setSavingDiary(false);
    }
  };

  const handleRemoveDiary = async () => {
    setSavingDiary(true);
    try {
      await removeDiaryEntry(title.id);
      setShowDiaryPicker(false);
    } finally {
      setSavingDiary(false);
    }
  };

  const openTitleVerdictCard = () => {
    const foundersCard: VerdictCardData = {
      title: title.title,
      slug: title.slug,
      releaseYear: title.releaseYear,
      language: title.language,
      mediaType: title.type,
      posterUrl: title.posterUrl,
      score: title.foundersCutScore,
      reviewerLabel: "THE FOUNDER'S CUT",
      quote: null,
      criticScore: title.criticScore,
      criticCount: title.criticReviewCount,
      roomScore: title.roomScore,
      roomCount: title.roomReviewCount,
    };
    const myCard: VerdictCardData | null = existingUserReview
      ? {
          title: title.title,
          slug: title.slug,
          releaseYear: title.releaseYear,
          language: title.language,
          mediaType: title.type,
          posterUrl: title.posterUrl,
          score: existingUserReview.score,
          isCriticCard: existingUserReview.userIsCritic,
          criticPublication: existingUserReview.userCriticPublication,
          externalReviewUrl: existingUserReview.externalReviewUrl,
          reviewerLabel: existingUserReview.userIsCritic
            ? `★ APPROVED CRITIC • ${
                existingUserReview.userCriticPublication ||
                existingUserReview.userName
              }`
            : `${existingUserReview.userName} • THE ROOM`,
          quote: existingUserReview.comment?.trim() || null,
        }
      : null;
    setVerdictCardState({ primary: foundersCard, alternate: myCard });
  };

  const openRoomReviewCard = (rev: RoomReviewDTO) => {
    const seasonSuffix =
      rev.seasonNumber > 0 ? ` • SEASON ${rev.seasonNumber}` : "";
    setVerdictCardState({
      primary: {
        title: title.title,
        slug: title.slug,
        releaseYear: title.releaseYear,
        language: title.language,
        mediaType: title.type,
        posterUrl: title.posterUrl,
        score: rev.score,
        isCriticCard: rev.userIsCritic,
        criticPublication: rev.userCriticPublication,
        externalReviewUrl: rev.externalReviewUrl,
        reviewerLabel: rev.userIsCritic
          ? `★ APPROVED CRITIC • ${rev.userCriticPublication || rev.userName}${seasonSuffix}`
          : `${rev.userName} • THE ROOM${seasonSuffix}`,
        quote: rev.comment?.trim() || null,
      },
      alternate: null,
    });
  };

  const [ticketRegion, setTicketRegion] = useState<TicketRegionCode>(
    initialTicketRegion ?? "GLOBAL"
  );
  useEffect(() => {
    setTicketRegion(resolveClientTicketRegion(initialTicketRegion));
  }, [initialTicketRegion]);

  const inTheatersNow = isMovieInTheatersNow(title);
  const isClassicMovie = isCatalogClassicMovie(
    title.type,
    title.releaseYear,
    Boolean(title.inTheaters)
  );
  const displayWatchProviders = getDisplayWatchProviders(title);
  const directTicketLinks = inTheatersNow
    ? buildTicketLinks(title.title, title.releaseYear, ticketRegion)
    : [];

  const backdrop = title.backdropUrl || title.posterUrl;

  return (
    <div className="pb-20">
      {/* Cinematic Backdrop Header */}
      <div
        data-cinema-hero="true"
        className="relative overflow-hidden pt-24 md:pt-32 pb-14 border-b border-white/10"
      >
        <div className="absolute inset-0">
          <img
            src={backdrop}
            alt={title.title}
            className="h-full w-full object-cover opacity-30 blur-[2px] scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#08090d] via-[#08090d]/85 to-black/65" />
        </div>

        <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white transition mb-6"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>

          <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] lg:grid-cols-[270px_1fr] gap-8 items-start">
            {/* Poster */}
            <div className="mx-auto md:mx-0 w-56 sm:w-64 md:w-full aspect-[2/3] overflow-hidden rounded-2xl border border-white/15 bg-[#121521] shadow-2xl shadow-black/80">
              <img
                src={title.posterUrl}
                alt={title.title}
                className="h-full w-full object-cover"
              />
            </div>

            {/* Metadata + Dual Scores */}
            <div className="space-y-6">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-zinc-300 mb-3">
                  <span className="rounded-md bg-white/10 px-2.5 py-1 uppercase tracking-wider text-yellow-300">
                    {title.type === "TV_SERIES" ? "TV Series" : "Movie"}
                  </span>
                  {title.certification && (
                    <span className="rounded-md border border-white/25 bg-white/5 px-2 py-0.5 text-[11px] font-black tracking-wide text-white">
                      {title.certification}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 text-zinc-300">
                    <Calendar className="h-3.5 w-3.5 text-zinc-400" />
                    {title.releaseYear}
                  </span>
                  {title.runtime && (
                    <span className="inline-flex items-center gap-1 text-zinc-300">
                      <Clock className="h-3.5 w-3.5 text-zinc-400" />
                      {title.runtime}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 text-zinc-300">
                    <Globe className="h-3.5 w-3.5 text-zinc-400" />
                    {title.language}
                  </span>
                </div>

                <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white">
                  {title.title}
                </h1>

                {title.tagline && (
                  <p className="mt-2 text-sm sm:text-base italic font-medium text-yellow-200/85">
                    &ldquo;{title.tagline}&rdquo;
                  </p>
                )}

                {title.directorOrCreator && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Clapperboard className="h-3.5 w-3.5 text-yellow-400/90" />
                      <span className="text-zinc-400">
                        {title.type === "TV_SERIES" ? "Created by" : "Directed by"}
                      </span>
                      <span className="font-bold text-white">
                        {title.directorOrCreator}
                      </span>
                    </span>
                  </div>
                )}

                {title.genres.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {title.genres.map((genre) => (
                      <span
                        key={genre}
                        className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-zinc-300"
                      >
                        {genre}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Short Intro */}
              <p className="text-sm sm:text-base text-zinc-200 leading-relaxed max-w-3xl">
                {title.intro}
              </p>

              {/* Quick Actions: Notify Me (if upcoming) + Watchlist + No-Spoiler Share */}
              <div className="flex flex-wrap items-center gap-3">
                {title.isUpcoming && (
                  <button
                    type="button"
                    disabled={togglingNotify}
                    onClick={handleToggleNotify}
                    className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs sm:text-sm font-extrabold transition cursor-pointer shadow-lg ${
                      isNotifying
                        ? "bg-yellow-400 text-black hover:bg-yellow-300 shadow-yellow-500/25"
                        : "border border-yellow-400/50 bg-yellow-400/15 text-yellow-200 hover:bg-yellow-400/25"
                    }`}
                  >
                    {isNotifying ? (
                      <>
                        <BellRing className="h-4 w-4" />
                        Notifying You When Reviewed ✓
                      </>
                    ) : (
                      <>
                        <Bell className="h-4 w-4" />
                        Notify Me When Reviewed
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  disabled={togglingWatchlist}
                  onClick={handleToggleWatchlist}
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
                    inWatchlist
                      ? "border border-rose-500/50 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
                      : "border border-white/15 bg-white/5 text-white hover:border-rose-400/50 hover:bg-white/10"
                  }`}
                >
                  <Heart
                    className={`h-4 w-4 ${
                      inWatchlist
                        ? "fill-rose-500 text-rose-500"
                        : "text-zinc-300"
                    }`}
                  />
                  {inWatchlist ? "In My Watchlist" : "Add to Watchlist"}
                </button>

                {/* Log Watched Venue (Watch Diary -> CineMontage Wrapped) */}
                {!title.isUpcoming && (
                  <div className="relative">
                    <button
                      type="button"
                      disabled={savingDiary}
                      onClick={() => {
                        if (!user) {
                          openAuthModal("register");
                          return;
                        }
                        setShowDiaryPicker((prev) => !prev);
                      }}
                      className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
                        diaryEntry
                          ? "border border-emerald-400/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                          : "border border-white/15 bg-white/5 text-zinc-200 hover:border-emerald-400/50 hover:text-white"
                      }`}
                    >
                      <Eye className="h-4 w-4" />
                      {diaryEntry
                        ? `Watched · ${
                            diaryEntry.venue === "IMAX"
                              ? "IMAX"
                              : diaryEntry.venue === "THEATER"
                                ? "Theater"
                                : "Couch"
                          }`
                        : "Log Watched"}
                    </button>

                    {showDiaryPicker && (
                      <div className="absolute left-0 top-full mt-2 z-30 w-56 rounded-2xl border border-white/15 bg-[#121624] p-3 shadow-2xl space-y-2">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 px-1">
                          Where did you watch it?
                        </p>
                        {(
                          [
                            { id: "IMAX", label: "IMAX / Dolby / 4DX" },
                            { id: "THEATER", label: "Regular Theater" },
                            { id: "COUCH", label: "Couch / OTT" },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleLogDiary(opt.id)}
                            className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-bold transition cursor-pointer ${
                              diaryEntry?.venue === opt.id
                                ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/40"
                                : "bg-white/5 text-zinc-200 hover:bg-white/10"
                            }`}
                          >
                            <span>{opt.label}</span>
                            {diaryEntry?.venue === opt.id && (
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                            )}
                          </button>
                        ))}
                        {diaryEntry && (
                          <button
                            type="button"
                            onClick={handleRemoveDiary}
                            className="w-full rounded-xl border border-rose-500/30 bg-rose-500/10 py-1.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500/20 transition cursor-pointer"
                          >
                            Remove from Diary
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {!title.isUpcoming && (
                  <button
                    type="button"
                    onClick={openTitleVerdictCard}
                    className="inline-flex items-center gap-2 rounded-full border border-yellow-400/40 bg-yellow-400/10 px-4 py-2 text-xs sm:text-sm font-bold text-yellow-200 hover:bg-yellow-400/20 transition cursor-pointer"
                  >
                    <ImageIcon className="h-4 w-4 text-yellow-400" />
                    Verdict Card
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs sm:text-sm font-semibold text-zinc-200 hover:border-white/30 hover:bg-white/10 hover:text-white transition cursor-pointer"
                >
                  {shareCopied ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-400" />
                      <span className="text-emerald-300">Link Copied!</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="h-4 w-4" />
                      {title.isUpcoming ? "Share Upcoming" : "Share Review"}
                    </>
                  )}
                </button>
              </div>

              {/* Where to Watch (Platform-Only — Clean Pills + Digital Release Date) */}
              {(displayWatchProviders.length > 0 ||
                title.digitalReleaseDate ||
                inTheatersNow) && (
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-zinc-300">
                      <Tv className="h-3.5 w-3.5 text-yellow-400" />
                      {title.isUpcoming ? "Releasing On" : "Where to Watch"}
                    </span>
                    <span className="text-[10px] text-zinc-500">
                      Data via TMDB / JustWatch
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {displayWatchProviders.map((provider, idx) => (
                      <div
                        key={`${provider.name}-${provider.type}-${idx}`}
                        className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                          provider.type === "THEATER"
                            ? "border-yellow-400/40 bg-yellow-400/15 text-yellow-200"
                            : provider.type === "RENT"
                              ? "border-white/10 bg-white/5 text-zinc-300"
                              : "border-white/15 bg-[#121624] text-white"
                        }`}
                      >
                        {provider.type === "THEATER" ? (
                          <Ticket className="h-4 w-4 text-yellow-400 shrink-0" />
                        ) : provider.logoUrl ? (
                          <img
                            src={provider.logoUrl}
                            alt={provider.name}
                            className="h-5 w-5 rounded-md object-contain shrink-0"
                            loading="lazy"
                          />
                        ) : (
                          <Tv className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                        )}
                        <span>{provider.name}</span>
                        {provider.type === "RENT" && (
                          <span className="text-[10px] font-semibold text-zinc-400">
                            Rent/Buy
                          </span>
                        )}
                      </div>
                    ))}
                    {title.digitalReleaseDate && (
                      <div className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/35 bg-indigo-500/15 px-3 py-1.5 text-xs font-bold text-indigo-200">
                        <Sparkles className="h-3.5 w-3.5 text-indigo-300 shrink-0" />
                        <span>
                          Digital / OTT:{" "}
                          {formatReleaseFull(
                            title.digitalReleaseDate,
                            title.releaseYear
                          )}
                        </span>
                      </div>
                    )}
                  </div>

                  {inTheatersNow && directTicketLinks.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-white/10">
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={directTicketLinks[0].url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-full bg-yellow-400 px-3.5 py-1.5 text-xs font-black text-black hover:bg-yellow-300 transition shadow-sm"
                        >
                          <Ticket className="h-3.5 w-3.5" />
                          {directTicketLinks[0].label}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                        <Link
                          href="/book-tickets"
                          className="text-[11px] font-bold text-emerald-300 hover:text-emerald-200 transition ml-auto"
                        >
                          All Movies in Theaters →
                        </Link>
                      </div>
                      {directTicketLinks.length > 1 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="text-zinc-400 font-semibold">
                            Book directly:
                          </span>
                          {directTicketLinks.slice(1).map((partner) => (
                            <a
                              key={partner.id}
                              href={partner.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-bold text-zinc-200 hover:border-yellow-400/45 hover:text-yellow-200 transition"
                            >
                              {partner.shortLabel}
                              <ExternalLink className="h-2.5 w-2.5 opacity-75" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Compact 1-Line Score Pill Strip (Hero) OR Coming Soon Countdown Card */}
              {title.isUpcoming ? (
                <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-br from-[#161926] via-[#12141e] to-[#0c0e16] p-6 shadow-xl space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-amber-400/15 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-amber-200">
                      <CalendarClock className="h-3.5 w-3.5" />
                      Coming Soon — Verdict Pending
                    </span>
                    <span className="text-xs font-semibold text-zinc-400">
                      {notifyCount > 0
                        ? `${notifyCount} ${notifyCount === 1 ? "member" : "members"} waiting for the verdict`
                        : "Be the first to get alerted"}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-baseline gap-3">
                    <p className="text-2xl sm:text-3xl font-black text-white">
                      {formatReleaseFull(title.releaseDate, title.releaseYear)}
                    </p>
                    {(() => {
                      const days = getDaysUntil(title.releaseDate);
                      if (days === null) return null;
                      return (
                        <span className="rounded-lg bg-yellow-400/15 border border-yellow-400/30 px-2.5 py-0.5 text-xs font-bold text-yellow-300">
                          {days <= 0
                            ? "Releasing Now"
                            : days === 1
                              ? "Tomorrow"
                              : `In ${days} days`}
                        </span>
                      );
                    })()}
                  </div>

                  <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed max-w-2xl">
                    Tap <strong className="text-yellow-300">Notify Me When Reviewed</strong>{" "}
                    above and we&apos;ll send you an alert the moment{" "}
                    <strong className="text-white">The Founder&apos;s Cut</strong>{" "}
                    score and watch verdict drop — zero spoilers, zero ads.
                  </p>

                  {/* Early Critics Score Strip on Upcoming Titles (when 1+ Approved Critics post early!) */}
                  {title.criticScore !== null && title.criticVerdict && title.criticReviewCount > 0 && (
                    <button
                      type="button"
                      onClick={scrollToReviews}
                      className="w-full text-left flex flex-wrap items-center justify-between gap-3 rounded-xl border border-purple-400/35 bg-purple-500/12 px-4 py-3 hover:border-purple-400/60 transition cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`flex h-11 min-w-[54px] items-center justify-center rounded-xl px-2.5 text-base font-black tabular-nums shadow-md ${title.criticVerdict.scoreBgClass}`}
                        >
                          {formatScore(title.criticScore)}
                          <span className="text-[11px] font-bold opacity-75 ml-0.5">/5</span>
                        </span>
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-purple-300">
                            <Star className="h-3.5 w-3.5 fill-purple-400 text-purple-300 shrink-0" />
                            Early Critics Score · {title.criticReviewCount}{" "}
                            {title.criticReviewCount === 1 ? "Review" : "Reviews"}
                          </p>
                          <p className="text-xs sm:text-sm font-bold text-white truncate mt-0.5">
                            {title.criticVerdict.message}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-extrabold text-purple-200 shrink-0">
                        Read Early Reviews ↓
                      </span>
                    </button>
                  )}
                </div>
              ) : (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={scrollToReviews}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      scrollToReviews();
                    }
                  }}
                  className="group w-full text-left rounded-2xl border border-white/15 bg-[#111420]/95 hover:border-yellow-400/45 transition shadow-2xl overflow-hidden cursor-pointer"
                >
                  <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/10">
                    {/* Pillar 1: The Founder's Cut */}
                    <div className="p-4 sm:p-5 space-y-3">
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex h-12 min-w-[62px] items-center justify-center rounded-xl px-2.5 text-xl font-black tabular-nums shadow-md ${
                            title.hasFoundersCut !== false
                              ? title.foundersCutVerdict.scoreBgClass
                              : "border border-white/10 bg-white/5 text-zinc-400"
                          }`}
                        >
                          {title.hasFoundersCut !== false ? (
                            <>
                              {formatScore(title.foundersCutScore)}
                              <span className="text-xs font-bold opacity-75 ml-0.5">
                                /5
                              </span>
                            </>
                          ) : (
                            "—"
                          )}
                        </span>
                        <div className="min-w-0 leading-tight space-y-0.5">
                          <p className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-yellow-400">
                            <Award className="h-3.5 w-3.5 shrink-0" />
                            {isMultiSeasonSeries
                              ? "Founder's Cut · Overall"
                              : "Founder's Cut"}
                          </p>
                          <p
                            className={`text-xs sm:text-sm font-extrabold truncate ${
                              title.hasFoundersCut !== false
                                ? title.foundersCutVerdict.accentText
                                : "text-zinc-400"
                            }`}
                          >
                            {title.hasFoundersCut !== false
                              ? title.foundersCutVerdict.shortTag
                              : "Not Yet Scored"}
                          </p>
                        </div>
                      </div>

                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className={`h-full rounded-full ${
                            title.hasFoundersCut !== false
                              ? title.foundersCutVerdict.barClass
                              : "bg-white/15"
                          }`}
                          style={{
                            width: `${
                              title.hasFoundersCut !== false
                                ? (title.foundersCutScore / 5) * 100
                                : 0
                            }%`,
                          }}
                        />
                      </div>

                      {title.hasFoundersCut !== false ? (
                        <div
                          className={`rounded-xl border px-3 py-2 text-[11px] font-bold leading-snug ${title.foundersCutVerdict.badgeClass}`}
                        >
                          {title.foundersCutVerdict.message}
                        </div>
                      ) : (
                        <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] font-semibold leading-snug text-zinc-400">
                          Awaiting Founder&apos;s Cut — scored by Approved Critics &amp; The Room
                        </div>
                      )}
                    </div>

                    {/* Pillar 2: Approved Critics */}
                    <div className="p-4 sm:p-5 space-y-3">
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex h-12 min-w-[62px] items-center justify-center rounded-xl px-2.5 text-xl font-black tabular-nums shadow-md ${
                            title.criticVerdict
                              ? title.criticVerdict.scoreBgClass
                              : "border border-purple-400/25 bg-purple-500/10 text-purple-300"
                          }`}
                        >
                          {title.criticScore !== null ? (
                            <>
                              {formatScore(title.criticScore)}
                              <span className="text-xs font-bold opacity-75 ml-0.5">
                                /5
                              </span>
                            </>
                          ) : (
                            "—"
                          )}
                        </span>
                        <div className="min-w-0 leading-tight space-y-0.5">
                          <p className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-purple-300">
                            <Star className="h-3.5 w-3.5 shrink-0 fill-purple-400 text-purple-300" />
                            Critics
                          </p>
                          <p className="text-xs sm:text-sm font-bold text-zinc-200 truncate">
                            {title.criticReviewCount > 0
                              ? `${title.criticReviewCount} ${
                                  title.criticReviewCount === 1
                                    ? "review"
                                    : "reviews"
                                }`
                              : "No critic reviews"}
                          </p>
                        </div>
                      </div>

                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className={`h-full rounded-full ${
                            title.criticVerdict
                              ? title.criticVerdict.barClass
                              : "bg-purple-500/35"
                          }`}
                          style={{
                            width: `${
                              title.criticScore !== null
                                ? (title.criticScore / 5) * 100
                                : 0
                            }%`,
                          }}
                        />
                      </div>

                      {title.criticVerdict ? (
                        <div
                          className={`rounded-xl border px-3 py-2 text-[11px] font-bold leading-snug ${title.criticVerdict.badgeClass}`}
                        >
                          {title.criticVerdict.message}
                        </div>
                      ) : (
                        <div className="rounded-xl border border-purple-400/20 bg-purple-500/10 px-3 py-2 text-[11px] font-semibold leading-snug text-zinc-300 flex items-center justify-between gap-2">
                          <span className="truncate">Approved critics only</span>
                          <Link
                            href="/account#critic-apply"
                            onClick={(e) => e.stopPropagation()}
                            className="text-purple-300 hover:text-purple-200 font-extrabold shrink-0 underline underline-offset-2"
                          >
                            Apply →
                          </Link>
                        </div>
                      )}
                    </div>

                    {/* Pillar 3: The Room (Audience) */}
                    <div className="p-4 sm:p-5 space-y-3">
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex h-12 min-w-[62px] items-center justify-center rounded-xl px-2.5 text-xl font-black tabular-nums shadow-md ${
                            title.roomVerdict
                              ? title.roomVerdict.scoreBgClass
                              : "border border-white/10 bg-white/5 text-zinc-400"
                          }`}
                        >
                          {title.roomScore !== null ? (
                            <>
                              {formatScore(title.roomScore)}
                              <span className="text-xs font-bold opacity-75 ml-0.5">
                                /5
                              </span>
                            </>
                          ) : (
                            "—"
                          )}
                        </span>
                        <div className="min-w-0 leading-tight space-y-0.5">
                          <p className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-indigo-300">
                            <Users className="h-3.5 w-3.5 shrink-0" />
                            The Room
                          </p>
                          <p className="text-xs sm:text-sm font-bold text-zinc-200 truncate">
                            {title.roomReviewCount > 0
                              ? `${title.roomReviewCount} ${
                                  title.roomReviewCount === 1
                                    ? "review"
                                    : "reviews"
                                }`
                              : "No reviews yet"}
                          </p>
                        </div>
                      </div>

                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className={`h-full rounded-full ${
                            title.roomVerdict
                              ? title.roomVerdict.barClass
                              : "bg-indigo-500/40"
                          }`}
                          style={{
                            width: `${
                              title.roomScore !== null
                                ? (title.roomScore / 5) * 100
                                : 0
                            }%`,
                          }}
                        />
                      </div>

                      <div
                        className={`rounded-xl border px-3 py-2 text-[11px] font-semibold leading-snug ${
                          title.roomVerdict
                            ? title.roomVerdict.badgeClass
                            : "border-white/10 bg-white/5 text-zinc-400"
                        }`}
                      >
                        {title.roomVerdict
                          ? title.roomVerdict.message
                          : "Be the first member to rate in The Room"}
                      </div>
                    </div>
                  </div>

                  {/* Action Footer Bar */}
                  <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-white/[0.03] px-4 sm:px-5 py-2.5">
                    <span className="text-[11px] font-semibold text-zinc-400">
                      Three perspectives · Founder&apos;s Cut, Approved Critics &amp; The Room below
                    </span>
                    <span className="text-xs font-extrabold text-yellow-300 group-hover:text-yellow-200 transition shrink-0">
                      {title.foundersCutReview
                        ? "Read Reviews ↓"
                        : "Jump to Reviews ↓"}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Below Hero */}
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 mt-10 space-y-12">
        {/* Official Trailer — Custom 2s Auto-Fade Cinema Player (Above Top Billed Cast) */}
        {title.trailerKey && (
          <CinemaTrailerPlayer
            trailerKey={title.trailerKey}
            title={title.title}
            backdropUrl={title.backdropUrl}
          />
        )}

        {/* Top Billed Cast (Hover Age + Clickable Filmography) + Film/Series Facts Sidebar */}
        <section className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-8 items-start">
          {/* Interactive Top Billed Cast */}
          <CastCarouselWithProfile
            castDetails={title.castDetails}
            titleSlug={title.slug}
            titleName={title.title}
            releaseDate={title.releaseDate}
            releaseYear={title.releaseYear}
          />

          {/* Facts Sidebar: Status, Certification, Director/Creator, Network/Studio, Language, Budget, Revenue */}
          <aside className="rounded-2xl border border-white/10 bg-[#10131d] p-5 space-y-4">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5 text-yellow-400" />
              {title.type === "TV_SERIES" ? "Series Facts" : "Movie Facts"}
            </h3>

            <dl className="grid grid-cols-2 lg:grid-cols-1 gap-4 text-sm">
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                  <BadgeCheck className="h-3.5 w-3.5 text-zinc-400" />
                  Status
                </dt>
                <dd className="mt-1 font-bold text-white">
                  {title.status || "Released"}
                </dd>
              </div>

              {title.certification && (
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                    <Info className="h-3.5 w-3.5 text-zinc-400" />
                    Content Rating
                  </dt>
                  <dd className="mt-1 font-bold text-white">
                    {title.certification}
                  </dd>
                </div>
              )}

              {title.directorOrCreator && (
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                    <Clapperboard className="h-3.5 w-3.5 text-zinc-400" />
                    {title.type === "TV_SERIES" ? "Created By" : "Director"}
                  </dt>
                  <dd className="mt-1 font-bold text-white">
                    {title.directorOrCreator}
                  </dd>
                </div>
              )}

              {title.networkOrStudio && (
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5 text-zinc-400" />
                    {title.type === "TV_SERIES" ? "Network" : "Studio"}
                  </dt>
                  <dd className="mt-1 font-bold text-white">
                    {title.networkOrStudio}
                  </dd>
                </div>
              )}

              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5 text-zinc-400" />
                  Original Language
                </dt>
                <dd className="mt-1 font-bold text-white">{title.language}</dd>
              </div>

              {title.type === "MOVIE" && (
                <>
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                      <DollarSign className="h-3.5 w-3.5 text-zinc-400" />
                      Budget
                    </dt>
                    <dd className="mt-1 font-bold text-white tabular-nums">
                      {formatUsd(title.budget)}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                      <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                      Revenue
                    </dt>
                    <dd className="mt-1 font-bold text-white tabular-nums">
                      {formatUsd(title.revenue)}
                    </dd>
                  </div>
                </>
              )}
            </dl>
          </aside>
        </section>

        {/* TV Series Seasons & Episode Guide Strip (with per-season 3 scores & clickable reviews) */}
        {title.type === "TV_SERIES" && title.seasons && title.seasons.length > 0 && (
          <SeasonsGuideSection
            seriesTitle={title.title}
            seriesPosterUrl={title.posterUrl}
            networkOrStudio={title.networkOrStudio}
            seasons={title.seasons}
            onRateSeason={
              user?.isCritic
                ? (seasonNum) => openRateModalForSeason(seasonNum)
                : !title.isUpcoming && isMultiSeasonSeries
                  ? (seasonNum) => openRateModalForSeason(seasonNum)
                  : undefined
            }
            isCriticUser={Boolean(user?.isCritic)}
          />
        )}

        {/* Unified Reviews Hub (After Trailer & Cast — Scores live in Hero Scoreboard above) */}
        <div
          id="verdicts-hub"
          className="scroll-mt-24 space-y-10 pt-6 border-t border-white/10"
        >
          {/* Founder's Editorial Review & IGN-style Verdict Scorecard (shown when available) */}
          {title.foundersCutReview && (
            <FoundersCutReviewCard
              reviewText={title.foundersCutReview}
              score={title.foundersCutScore}
              mediaType={title.type}
              titleName={title.title}
              isClassic={isClassicMovie}
              isOverallSeriesVerdict={isMultiSeasonSeries}
              updatedAt={title.updatedAt ?? title.createdAt}
            />
          )}

          {/* Compact Editorial & Scoring Methodology Note */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#10131d]/70 px-5 py-4">
            <div className="flex items-start gap-3 min-w-0 max-w-3xl">
              <Info className="h-4 w-4 text-yellow-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-xs font-extrabold uppercase tracking-wider text-zinc-200">
                  How Our Scoring Works
                </p>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  All verdicts use our 21-step 0–5 watch scale.{" "}
                  <strong className="text-purple-300">Approved Critics</strong>{" "}
                  are human-vetted and isolated from audience scores (with early
                  press-screening access), while{" "}
                  <strong className="text-indigo-300">The Room</strong> unlocks
                  on release day (00:00 GMT) to prevent review-bombing.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0 pl-7 md:pl-0">
              <Link
                href="/why-cinemontage"
                className="inline-flex items-center gap-1 rounded-full border border-yellow-400/30 bg-yellow-400/10 px-3.5 py-1.5 text-xs font-bold text-yellow-300 hover:bg-yellow-400/20 transition whitespace-nowrap"
              >
                Our Scale →
              </Link>
              <Link
                href="/critics/code-of-conduct"
                className="inline-flex items-center gap-1 rounded-full border border-purple-400/30 bg-purple-500/12 px-3.5 py-1.5 text-xs font-bold text-purple-200 hover:bg-purple-500/22 transition whitespace-nowrap"
              >
                Critic Standards →
              </Link>
            </div>
          </div>

        {/* Multi-Season Filter Strip for Approved Critics & The Room */}
        {!title.isUpcoming && isMultiSeasonSeries && (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-[#10131d]/80 px-4 py-3">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-400 mr-1">
              Filter Reviews:
            </span>
            <button
              type="button"
              onClick={() => setActiveSeasonFilter(null)}
              className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                activeSeasonFilter === null
                  ? "bg-yellow-400 text-black"
                  : "border border-white/10 bg-white/5 text-zinc-300 hover:border-yellow-400/40 hover:text-white"
              }`}
            >
              All Seasons ({sortedReviews.length})
            </button>
            {airedSeasonsDesc.map((s) => {
              const count = sortedReviews.filter(
                (r) => r.seasonNumber === s.seasonNumber
              ).length;
              const isSelected = activeSeasonFilter === s.seasonNumber;
              return (
                <button
                  key={s.seasonNumber}
                  type="button"
                  onClick={() => setActiveSeasonFilter(s.seasonNumber)}
                  className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                    isSelected
                      ? "bg-yellow-400 text-black"
                      : "border border-white/10 bg-white/5 text-zinc-300 hover:border-yellow-400/40 hover:text-white"
                  }`}
                >
                  S{s.seasonNumber}
                  {count > 0 ? ` (${count})` : ""}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setActiveSeasonFilter(0)}
              className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                activeSeasonFilter === 0
                  ? "bg-yellow-400 text-black"
                  : "border border-white/10 bg-white/5 text-zinc-300 hover:border-yellow-400/40 hover:text-white"
              }`}
            >
              Overall ({sortedReviews.filter((r) => r.seasonNumber === 0).length})
            </button>
          </div>
        )}

        {/* Row 2A: APPROVED CRITICS — Always unlocked so accredited critics can post early screening reviews! */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2.5">
                <span className="h-5 w-1 rounded-full bg-purple-400" />
                <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center gap-2">
                  {title.isUpcoming ? "Early Approved Critics" : "Approved Critics"}
                </h2>
                <span className="rounded-full bg-purple-500/15 border border-purple-400/30 px-2.5 py-0.5 text-xs font-bold text-purple-200 tabular-nums">
                  {criticReviews.length}
                </span>
              </div>

              {title.criticScore !== null && title.criticVerdict && (
                <div className="inline-flex items-center gap-2 rounded-full border border-purple-400/25 bg-[#10131d] pl-1.5 pr-3 py-1">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-black tabular-nums ${title.criticVerdict.scoreBgClass}`}
                  >
                    {formatScore(title.criticScore)}/5
                  </span>
                  <span
                    className={`text-[11px] font-bold ${title.criticVerdict.accentText}`}
                  >
                    {title.criticVerdict.shortTag}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/critics"
                className="hidden sm:inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-bold text-zinc-300 hover:border-purple-400/40 hover:text-white transition"
              >
                All Critics →
              </Link>
              {user?.isCritic ? (
                <button
                  type="button"
                  onClick={() => openRateModalForSeason()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-purple-500 px-4 py-2 text-xs font-black text-white hover:bg-purple-400 transition cursor-pointer"
                >
                  <Star className="h-3.5 w-3.5 fill-white" />
                  {hasMultipleReviewableSeasons
                    ? userReviewsForTitle.length > 0
                      ? `Rate / Edit Seasons (${userReviewsForTitle.length})`
                      : `Post ${title.isUpcoming ? "Early " : ""}Critic Review (S${latestAiredSeasonNumber})`
                    : existingUserReview
                      ? `Edit My Critic Review (${formatScore(existingUserReview.score)}/5)`
                      : title.isUpcoming
                        ? "Post Early Critic Review"
                        : "Post Critic Review"}
                </button>
              ) : (
                <Link
                  href="/account#critic-apply"
                  className="inline-flex items-center gap-1.5 rounded-full border border-purple-400/35 bg-purple-500/10 px-3.5 py-1.5 text-xs font-bold text-purple-200 hover:bg-purple-500/20 transition"
                >
                  <Star className="h-3.5 w-3.5 fill-purple-300 text-purple-300" />
                  Apply as a Critic →
                </Link>
              )}
            </div>
          </div>

          {criticReviews.length > 0 ? (
            <div className="flex gap-4 overflow-x-auto pb-3 pt-0.5 snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {criticReviews.map((rev) => (
                <RoomReviewCard
                  key={rev.id}
                  review={rev}
                  mediaType={title.type}
                  isClassic={isClassicMovie}
                  isCurrentUser={user?.userId === rev.userId}
                  isFollowedReviewer={followingIds.has(rev.userId)}
                  canAdminDelete={user?.role === "ADMIN"}
                  onDelete={handleDeleteReview}
                  carouselMode
                  showSeasonTag={hasMultipleReviewableSeasons}
                  onExpandReview={(r) => setExpandedRoomReview(r)}
                  onShareCard={openRoomReviewCard}
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-purple-400/20 bg-purple-500/[0.05] px-5 py-4">
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-white">
                  {title.isUpcoming
                    ? `No early Approved Critic reviews for ${title.title} yet`
                    : `No Approved Critic reviews for ${title.title} yet`}
                </p>
                <p className="text-xs text-zinc-400">
                  {title.isUpcoming
                    ? "Accredited critics with press-screening or festival access can post early verdicts ahead of release day — while The Room stays locked until opening day."
                    : "Critic scores stay separate from audience ratings so they are never skewed by review-bombing. Publish on YouTube, RT, IMDb, IGN, or a film blog?"}
                </p>
              </div>
              {user?.isCritic ? (
                <button
                  type="button"
                  onClick={() => openRateModalForSeason()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-purple-500 px-4 py-2 text-xs font-black text-white hover:bg-purple-400 transition shrink-0 cursor-pointer"
                >
                  <Star className="h-3.5 w-3.5 fill-white" />
                  {title.isUpcoming ? "Post Early Review" : "Post Critic Review"}
                </button>
              ) : (
                <Link
                  href="/account#critic-apply"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-purple-500 px-4 py-2 text-xs font-black text-white hover:bg-purple-400 transition shrink-0"
                >
                  Apply to Join Critics →
                </Link>
              )}
            </div>
          )}
        </section>

        {/* Row 2B: THE ROOM — Audience Reviews Carousel (Standard + Verified Members) */}
        {title.isUpcoming ? (
          <section className="rounded-2xl border border-white/10 bg-[#10131d]/70 p-8 text-center space-y-2">
            <Users className="mx-auto h-6 w-6 text-indigo-400" />
            <h2 className="text-lg font-black text-white">
              The Room Opens on Release Day
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-md mx-auto">
              To keep scores honest, member reviews unlock once{" "}
              <span className="text-zinc-200 font-semibold">{title.title}</span>{" "}
              releases. Tap <strong className="text-yellow-300">Notify Me</strong>{" "}
              above to be first in The Room!
            </p>
          </section>
        ) : (
          <section className="space-y-4">
            {/* Carousel Header Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="h-5 w-1 rounded-full bg-indigo-400" />
                  <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                    The Room Reviews
                  </h2>
                  <span className="rounded-full bg-white/8 px-2.5 py-0.5 text-xs font-bold text-zinc-300 tabular-nums">
                    {audienceReviews.length}
                  </span>
                </div>

                {title.roomScore !== null && title.roomVerdict && (
                  <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#10131d] pl-1.5 pr-3 py-1">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-black tabular-nums ${title.roomVerdict.scoreBgClass}`}
                    >
                      {formatScore(title.roomScore)}/5
                    </span>
                    <span
                      className={`text-[11px] font-bold ${title.roomVerdict.accentText}`}
                    >
                      {title.roomVerdict.shortTag}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!user?.isCritic && (
                  <button
                    type="button"
                    onClick={() => openRateModalForSeason()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-yellow-400 px-4 py-2 text-xs font-black text-black hover:bg-yellow-300 transition shadow-md shadow-yellow-400/15 cursor-pointer"
                  >
                    {isMultiSeasonSeries ? (
                      userReviewsForTitle.length > 0 ? (
                        <>
                          <Pencil className="h-3.5 w-3.5" />
                          Rate / Edit Seasons ({userReviewsForTitle.length})
                        </>
                      ) : (
                        <>
                          <Plus className="h-4 w-4" />
                          Rate in The Room (S{latestAiredSeasonNumber})
                        </>
                      )
                    ) : existingUserReview ? (
                      <>
                        <Pencil className="h-3.5 w-3.5" />
                        Edit My Review ({formatScore(existingUserReview.score)}/5)
                      </>
                    ) : (
                      <>
                        <Plus className="h-4 w-4" />
                        Rate in The Room
                      </>
                    )}
                  </button>
                )}

                {audienceReviews.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowAllReviewsModal(true)}
                    className="rounded-full border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-bold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-300 transition cursor-pointer"
                  >
                    View All
                  </button>
                )}

                {audienceReviews.length > 1 && (
                  <div className="hidden sm:flex items-center gap-1.5 ml-1">
                    <button
                      type="button"
                      onClick={() => scrollRoomCarousel("left")}
                      className="rounded-full border border-white/15 bg-[#10131d] p-2 text-zinc-300 hover:border-yellow-400/50 hover:text-yellow-300 transition cursor-pointer"
                      aria-label="Scroll reviews left"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollRoomCarousel("right")}
                      className="rounded-full border border-white/15 bg-[#10131d] p-2 text-zinc-300 hover:border-yellow-400/50 hover:text-yellow-300 transition cursor-pointer"
                      aria-label="Scroll reviews right"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {feedback && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-300">
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {feedback}
                </span>
                <div className="flex items-center gap-2.5">
                  {existingUserReview && (
                    <button
                      type="button"
                      onClick={() => openRoomReviewCard(existingUserReview)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-yellow-400 px-3 py-1 text-[11px] font-black text-black hover:bg-yellow-300 transition cursor-pointer"
                    >
                      <ImageIcon className="h-3 w-3" />
                      Share My Verdict Card
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setFeedback(null)}
                    className="text-emerald-200/70 hover:text-white cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {audienceReviews.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 bg-[#10131d]/60 p-10 text-center space-y-3">
                <Users className="mx-auto h-6 w-6 text-indigo-400" />
                <div>
                  <p className="text-base font-bold text-white">
                    The Room is quiet so far
                  </p>
                  <p className="text-sm text-zinc-400 mt-1">
                    Be the first audience member to rate{" "}
                    <span className="text-zinc-200">{title.title}</span> on the
                    0–5 stepped scale.
                  </p>
                </div>
                {!user?.isCritic && (
                  <button
                    type="button"
                    onClick={() => openRateModalForSeason()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-yellow-400 px-5 py-2.5 text-xs font-black text-black hover:bg-yellow-300 transition cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    {isMultiSeasonSeries && activeSeasonFilter !== null
                      ? `Be the First to Rate ${formatSeasonLabel(activeSeasonFilter)}`
                      : "Be the First to Rate"}
                  </button>
                )}
              </div>
            ) : (
              <div
                ref={roomCarouselRef}
                className="flex gap-4 overflow-x-auto pb-3 pt-0.5 snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {audienceReviews.map((rev) => (
                  <RoomReviewCard
                    key={rev.id}
                    review={rev}
                    mediaType={title.type}
                    isClassic={isClassicMovie}
                    isCurrentUser={user?.userId === rev.userId}
                    isFollowedReviewer={followingIds.has(rev.userId)}
                    canAdminDelete={user?.role === "ADMIN"}
                    onDelete={handleDeleteReview}
                    carouselMode
                    showSeasonTag={isMultiSeasonSeries}
                    onExpandReview={(r) => setExpandedRoomReview(r)}
                    onShareCard={openRoomReviewCard}
                  />
                ))}
              </div>
            )}
          </section>
        )}
        </div>

        {/* More Like This — Genre & Cast Similarity Row */}
        {similarTitles.length > 0 && (
          <section className="space-y-4 pt-4 border-t border-white/10">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                  More Like This
                </h2>
                <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
                  Similar {title.type === "TV_SERIES" ? "series & titles" : "movies & titles"}
                  {title.genres.length > 0
                    ? ` in ${title.genres.slice(0, 3).join(", ")}`
                    : ""}
                </p>
              </div>
              <Link
                href={`/explore?type=${title.type}`}
                className="text-xs font-semibold text-yellow-400 hover:text-yellow-300 transition"
              >
                Explore More →
              </Link>
            </div>

            <div className="no-scrollbar flex gap-3.5 sm:gap-4 overflow-x-auto snap-x snap-mandatory pb-3 pt-1">
              {similarTitles.map((sim) => (
                <PosterCard key={sim.id} title={sim} />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Enter The Room (Rate / Write Review) Modal */}
      {showRateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowRateModal(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border border-white/15 bg-[#10131d] p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-black text-white flex items-center gap-2">
                  {user?.isCritic ? (
                    <>
                      <Star className="h-5 w-5 fill-purple-400 text-purple-300" />
                      Post Approved Critic Review
                    </>
                  ) : (
                    <>
                      <Users className="h-5 w-5 text-indigo-400" />
                      Enter The Room
                    </>
                  )}
                </h2>
                <p className="text-xs text-zinc-400 mt-1">
                  {user?.isCritic ? (
                    <>
                      Your score counts toward the official{" "}
                      <strong className="text-purple-300">Critics Score</strong>{" "}
                      for <strong className="text-zinc-200">{title.title}</strong>.
                    </>
                  ) : (
                    <>
                      Rate <strong className="text-zinc-200">{title.title}</strong>{" "}
                      on the 0–5 stepped CineMontage scale.
                    </>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRateModal(false)}
                className="rounded-xl border border-white/10 bg-white/5 p-2 text-zinc-400 hover:bg-white/15 hover:text-white transition cursor-pointer"
                aria-label="Close rating modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!user ? (
              <div className="rounded-2xl border border-white/10 bg-[#08090d] p-6 text-center space-y-4">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-400/25">
                  <Lock className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-white">
                    Account required to review
                  </p>
                  <p className="text-xs text-zinc-400 mt-1">
                    Guests can read all reviews freely. Create a free account to
                    post your verdict in The Room.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowRateModal(false);
                      openAuthModal("register");
                    }}
                    className="flex-1 rounded-xl bg-yellow-400 px-4 py-2.5 text-xs font-bold text-black hover:bg-yellow-300 transition cursor-pointer"
                  >
                    Create Free Account
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowRateModal(false);
                      openAuthModal("login");
                    }}
                    className="flex-1 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10 transition cursor-pointer"
                  >
                    Sign In
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleRequestSaveReview} className="space-y-4">
                {/* Multi-Season Picker (Latest aired season selected by default; Critics can also pick upcoming seasons!) */}
                {hasMultipleReviewableSeasons && (
                  <div className="space-y-2 rounded-2xl border border-white/10 bg-[#08090d] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-300">
                        Select Season
                      </span>
                      <span className="text-[11px] font-bold text-yellow-300">
                        {formatSeasonLabel(selectedReviewSeason)}
                        {selectedReviewSeason === latestAiredSeasonNumber
                          ? " · Latest"
                          : ""}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {reviewableSeasonsDesc.map((s) => {
                        const active = selectedReviewSeason === s.seasonNumber;
                        const isUpcomingSeason = isSeasonUpcoming(s.airDate);
                        const hasMine = userReviewsForTitle.some(
                          (r) => r.seasonNumber === s.seasonNumber
                        );
                        return (
                          <button
                            key={s.seasonNumber}
                            type="button"
                            onClick={() => handleSelectModalSeason(s.seasonNumber)}
                            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                              active
                                ? "bg-yellow-400 text-black shadow-sm"
                                : "border border-white/10 bg-white/5 text-zinc-300 hover:border-yellow-400/50 hover:text-white"
                            }`}
                          >
                            <span>
                              S{s.seasonNumber}
                              {isUpcomingSeason
                                ? " · Early"
                                : s.seasonNumber === latestAiredSeasonNumber
                                  ? " · Latest"
                                  : ""}
                            </span>
                            {hasMine && (
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  active ? "bg-emerald-900" : "bg-emerald-400"
                                }`}
                                title="Already reviewed"
                              />
                            )}
                          </button>
                        );
                      })}
                      {(() => {
                        const active = selectedReviewSeason === 0;
                        const hasMine = userReviewsForTitle.some(
                          (r) => r.seasonNumber === 0
                        );
                        return (
                          <button
                            type="button"
                            onClick={() => handleSelectModalSeason(0)}
                            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                              active
                                ? "bg-yellow-400 text-black shadow-sm"
                                : "border border-white/10 bg-white/5 text-zinc-300 hover:border-yellow-400/50 hover:text-white"
                            }`}
                          >
                            <span>Overall Series</span>
                            {hasMine && (
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  active ? "bg-emerald-900" : "bg-emerald-400"
                                }`}
                                title="Already reviewed"
                              />
                            )}
                          </button>
                        );
                      })()}
                    </div>
                  </div>
                )}

                <SteppedScorePicker
                  value={score}
                  onChange={setScore}
                  mediaType={title.type}
                  label={
                    user?.isCritic
                      ? isMultiSeasonSeries
                        ? `Your Critic Score · ${formatSeasonLabel(selectedReviewSeason)}`
                        : "Your Critic Score"
                      : isMultiSeasonSeries
                        ? `Your Room Score · ${formatSeasonLabel(selectedReviewSeason)}`
                        : "Your Room Score"
                  }
                />

                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                    {user?.isCritic
                      ? "Short Excerpt or Review (optional)"
                      : "Your Review (optional)"}
                  </label>
                  <textarea
                    rows={5}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    maxLength={10000}
                    placeholder={
                      user?.isCritic
                        ? "Share a crisp 2–3 line takeaway (or your full take)…"
                        : "What stood out? Worth IMAX, big TV, or skip?"
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none resize-y"
                  />
                </div>

                {user?.isCritic && (
                  <div>
                    <label className="block text-xs font-semibold text-purple-200 mb-1.5">
                      Link to Your Full Review — Article or Video (optional)
                    </label>
                    <input
                      type="url"
                      value={externalReviewUrl}
                      onChange={(e) => setExternalReviewUrl(e.target.value)}
                      maxLength={500}
                      placeholder="https://yoursite.com/review-url or https://youtube.com/watch?v=..."
                      className="w-full rounded-xl border border-purple-400/25 bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-purple-400 focus:outline-none"
                    />
                    <p className="text-[11px] text-zinc-500 mt-1">
                      Adds a clickable &ldquo;Read Full Review&rdquo; button on your review card &amp; co-brands your Share Verdict Card.
                    </p>
                  </div>
                )}

                {error && (
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                    {error}
                  </div>
                )}

                <div className="flex items-center gap-2.5">
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-yellow-400 py-3 text-sm font-black text-black hover:bg-yellow-300 disabled:opacity-60 transition cursor-pointer"
                  >
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    {existingReviewForSelectedSeason
                      ? isMultiSeasonSeries
                        ? `Update ${formatSeasonLabel(selectedReviewSeason)} Review`
                        : "Update My Review"
                      : isMultiSeasonSeries
                        ? `Post ${formatSeasonLabel(selectedReviewSeason)} Review`
                        : user?.isCritic
                          ? "Post Critic Review"
                          : "Post to The Room"}
                  </button>

                  {existingReviewForSelectedSeason && (
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() =>
                        handleDeleteReview(existingReviewForSelectedSeason.id)
                      }
                      className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-rose-300 hover:bg-rose-500/20 transition cursor-pointer"
                      title="Delete this review"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* View All Room Reviews Modal */}
      {showAllReviewsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowAllReviewsModal(false)}
        >
          <div
            className="flex flex-col w-full max-w-3xl max-h-[88vh] rounded-3xl border border-white/15 bg-[#0d1019] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#121624] px-6 py-4">
              <div>
                <h3 className="text-base sm:text-lg font-black text-white">
                  All Room Reviews — {title.title} ({reviews.length})
                </h3>
                <p className="text-xs text-zinc-400">
                  Click any member to see all of their verdicts on theCineMontage
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAllReviewsModal(false)}
                className="rounded-xl border border-white/10 bg-white/5 p-2 text-zinc-300 hover:bg-white/15 hover:text-white transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-3.5">
              {filteredReviews.map((rev) => (
                <RoomReviewCard
                  key={rev.id}
                  review={rev}
                  mediaType={title.type}
                  isClassic={isClassicMovie}
                  isCurrentUser={user?.userId === rev.userId}
                  isFollowedReviewer={followingIds.has(rev.userId)}
                  canAdminDelete={user?.role === "ADMIN"}
                  onDelete={handleDeleteReview}
                  showSeasonTag={isMultiSeasonSeries}
                  onShareCard={openRoomReviewCard}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Expanded Single Room Review Reader Modal */}
      {expandedRoomReview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setExpandedRoomReview(null)}
        >
          <div
            className="w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-3xl border border-white/15 bg-[#0d1019] p-4 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-2 pt-1">
              <span className="text-xs font-extrabold uppercase tracking-wider text-zinc-400">
                {expandedRoomReview.userIsCritic ? "Full Critic Review" : "Full Room Review"} · {title.title}
              </span>
              <button
                type="button"
                onClick={() => setExpandedRoomReview(null)}
                className="rounded-xl border border-white/10 bg-white/5 p-1.5 text-zinc-300 hover:bg-white/15 hover:text-white transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <RoomReviewCard
              review={expandedRoomReview}
              mediaType={title.type}
              isClassic={isClassicMovie}
              isCurrentUser={user?.userId === expandedRoomReview.userId}
              canAdminDelete={user?.role === "ADMIN"}
              onDelete={(id) => {
                setExpandedRoomReview(null);
                handleDeleteReview(id);
              }}
            />
          </div>
        </div>
      )}

      {/* Shareable Verdict Card (9:16 Story & 1:1 Post PNG) Modal */}
      {verdictCardState && (
        <ShareVerdictCardModal
          data={verdictCardState.primary}
          alternateData={verdictCardState.alternate}
          onClose={() => setVerdictCardState(null)}
        />
      )}

      {/* Confirmation Modal before posting/updating Room Score */}
      {showConfirmModal && (() => {
        const chosenVerdict = getVerdict(score, title.type, {
          isClassic: isClassicMovie,
        });
        const trimmedComment = comment.trim();
        return (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-room-score-title"
            onClick={() => !saving && setShowConfirmModal(false)}
          >
            <div
              className="w-full max-w-md rounded-2xl border border-white/15 bg-[#10131d] p-6 shadow-2xl space-y-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-yellow-400">
                    <Users className="h-3.5 w-3.5" />
                    Confirm Your Room Score
                  </span>
                  <h3
                    id="confirm-room-score-title"
                    className="mt-1 text-lg font-black text-white"
                  >
                    Are you sure you want to{" "}
                    {existingReviewForSelectedSeason ? "update" : "post"} this score?
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => !saving && setShowConfirmModal(false)}
                  className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition cursor-pointer"
                  aria-label="Close confirmation"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#08090d] p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">
                      {title.title}
                    </p>
                    {isMultiSeasonSeries && (
                      <p className="text-[11px] font-bold text-yellow-300 mt-0.5">
                        {formatSeasonLabel(selectedReviewSeason)}
                      </p>
                    )}
                  </div>
                  <span
                    className={`shrink-0 rounded-lg px-2.5 py-1 text-sm font-black tabular-nums ${chosenVerdict.scoreBgClass}`}
                  >
                    {formatScore(score)} / 5
                  </span>
                </div>
                <div
                  className={`rounded-lg border px-3 py-2 text-xs font-bold ${chosenVerdict.badgeClass}`}
                >
                  {chosenVerdict.message}
                </div>
                {trimmedComment && (
                  <p className="text-xs text-zinc-300 line-clamp-3 border-t border-white/10 pt-2.5">
                    &ldquo;{trimmedComment}&rdquo;
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setShowConfirmModal(false)}
                  className="flex-1 rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm font-semibold text-zinc-200 hover:bg-white/10 disabled:opacity-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleConfirmSaveReview}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-yellow-400 py-2.5 text-sm font-bold text-black hover:bg-yellow-300 disabled:opacity-60 transition cursor-pointer"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Confirm &amp; {existingReviewForSelectedSeason ? "Update" : "Post"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
