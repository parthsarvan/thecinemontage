"use client";

import React, { useState } from "react";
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
} from "lucide-react";
import { formatScore, getVerdict, type MediaType, type VerdictInfo } from "@/lib/scoring";
import {
  parseRoomComment,
  tierStripeClass,
  formatRelativeDate,
} from "./RoomReviewCard";

export interface MemberPublicReviewDTO {
  id: string;
  score: number;
  verdict: VerdictInfo;
  comment: string | null;
  createdAt: string;
  updatedAt: string;
  title: {
    id: string;
    slug: string;
    title: string;
    type: MediaType;
    releaseYear: number;
    posterUrl: string;
    language: string;
    foundersCutScore: number;
    foundersCutVerdict: VerdictInfo;
  };
}

export interface MemberPublicProfileDTO {
  id: string;
  name: string;
  memberSince: string;
  reviewCount: number;
  movieCount: number;
  seriesCount: number;
  averageScore: number | null;
  reviews: MemberPublicReviewDTO[];
}

export function MemberProfileClient({
  member,
}: {
  member: MemberPublicProfileDTO;
}) {
  const [tab, setTab] = useState<"ALL" | "MOVIE" | "TV_SERIES">("ALL");
  const [copied, setCopied] = useState(false);

  const filtered = member.reviews.filter((r) => {
    if (tab === "ALL") return true;
    return r.title.type === tab;
  });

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
      // User dismissed share sheet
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

      {/* Member Header Card (RT-inspired, 100% ad-free & privacy-safe) */}
      <header className="relative overflow-hidden rounded-3xl border border-white/12 bg-gradient-to-br from-[#141827] via-[#101320] to-[#0a0c14] p-6 sm:p-8 shadow-2xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4 sm:gap-5">
            <div className="flex h-16 w-16 sm:h-20 sm:w-20 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-purple-600 to-fuchsia-600 text-xl sm:text-2xl font-black text-white uppercase shadow-lg shadow-indigo-500/20 ring-2 ring-white/15">
              {member.name.slice(0, 2)}
            </div>
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-indigo-200">
                <Users className="h-3 w-3" />
                The Room Member
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                {member.name}
              </h1>
              <p className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
                <Calendar className="h-3.5 w-3.5 text-zinc-500" />
                Member since {memberSinceFormatted}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleShare}
            className="self-start sm:self-center inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold text-white hover:border-yellow-400/50 hover:text-yellow-300 transition cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                Link Copied
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5" />
                Share Profile
              </>
            )}
          </button>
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

      {/* Filter Tabs (All | Movies | TV Series) */}
      <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#10131d] p-1">
          {[
            { id: "ALL" as const, label: `All (${member.reviewCount})`, icon: Sparkles },
            { id: "MOVIE" as const, label: `Movies (${member.movieCount})`, icon: Film },
            { id: "TV_SERIES" as const, label: `TV Series (${member.seriesCount})`, icon: Tv },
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
          <p className="text-base font-bold text-white">No reviews in this category yet</p>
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
          {filtered.map((rev) => {
            const parsed = rev.comment ? parseRoomComment(rev.comment) : null;
            return (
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
                  {/* Top row: Movie Poster + Info + Dual Score Comparison */}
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
                            {rev.title.type === "TV_SERIES" ? "TV Series" : "Movie"}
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
                              className={rev.title.foundersCutVerdict.accentText}
                            >
                              {formatScore(rev.title.foundersCutScore)}/5
                            </strong>
                          </span>
                          <span>•</span>
                          <span>Reviewed {formatRelativeDate(rev.updatedAt)}</span>
                        </div>
                      </div>
                    </Link>

                    {/* Member's Score Stamp */}
                    <div className="flex items-center gap-3 self-start sm:self-center shrink-0">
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
                    </div>
                  </div>

                  {/* Category Chips */}
                  {parsed && parsed.categories.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {parsed.categories.map((cat, idx) => {
                        const normalized5 = (cat.score / cat.max) * 5;
                        const catVerdict = getVerdict(
                          normalized5,
                          rev.title.type
                        );
                        return (
                          <div
                            key={`${cat.label}-${idx}`}
                            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#080a10] px-3 py-1.5"
                          >
                            <span className="text-xs font-semibold text-zinc-300">
                              {cat.label}
                            </span>
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[11px] font-black tabular-nums ${catVerdict.scoreBgClass}`}
                            >
                              {cat.score}/{cat.max}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Written Prose */}
                  {parsed && parsed.proseParagraphs.length > 0 && (
                    <div className="space-y-2 text-sm text-zinc-200 leading-relaxed">
                      {parsed.proseParagraphs.map((para, idx) => (
                        <p key={idx} className="whitespace-pre-line">
                          {para}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
