"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  Film,
  Tv,
  Clock,
  Award,
  Download,
  Ticket,
  Trash2,
  Loader2,
  Lock,
  Calendar,
  ArrowRight,
} from "lucide-react";
import { useAuth } from "./AuthProvider";
import { formatScore, type MediaType, type VerdictInfo } from "@/lib/scoring";

interface WrappedPayload {
  year: number;
  memberName: string;
  memberId: string;
  persona: string;
  totalTitles: number;
  movieCount: number;
  seriesCount: number;
  totalHours: number;
  reviewCount: number;
  averageScore: number | null;
  venueCounts: { IMAX: number; THEATER: number; COUCH: number };
  topGenres: Array<{ name: string; count: number }>;
  topLanguages: Array<{ name: string; count: number }>;
  highestRatedTitle: {
    id: string;
    slug: string;
    title: string;
    type: MediaType;
    releaseYear: number;
    posterUrl: string;
    score: number;
    verdict: VerdictInfo;
  } | null;
  diaryTimeline: Array<{
    id: string;
    titleId: string;
    venue: "IMAX" | "THEATER" | "COUCH";
    watchedOn: string;
    myScore: number | null;
    myVerdict: VerdictInfo | null;
    title: {
      id: string;
      slug: string;
      title: string;
      type: MediaType;
      releaseYear: number;
      language: string;
      posterUrl: string;
      foundersCutScore: number;
    };
  }>;
}

const VENUE_BADGE: Record<
  "IMAX" | "THEATER" | "COUCH",
  { label: string; cls: string }
> = {
  IMAX: {
    label: "IMAX / Dolby",
    cls: "border-emerald-400/40 bg-emerald-500/15 text-emerald-300",
  },
  THEATER: {
    label: "Theater",
    cls: "border-yellow-400/40 bg-yellow-400/15 text-yellow-200",
  },
  COUCH: {
    label: "Couch / OTT",
    cls: "border-indigo-400/40 bg-indigo-500/15 text-indigo-200",
  },
};

export function WrappedClient() {
  const { user, loading: authLoading, openAuthModal, removeDiaryEntry } =
    useAuth();
  const currentYear = new Date().getUTCFullYear();
  const [year, setYear] = useState(currentYear);
  const [wrapped, setWrapped] = useState<WrappedPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const loadWrapped = useCallback(async () => {
    if (!user) {
      setWrapped(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/wrapped?year=${year}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setWrapped(data.wrapped ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, [user, year]);

  useEffect(() => {
    loadWrapped();
  }, [loadWrapped]);

  const handleRemoveDiary = async (titleId: string) => {
    await removeDiaryEntry(titleId);
    await loadWrapped();
  };

  const handleDownloadWrappedCard = async () => {
    if (!wrapped || !canvasRef.current) return;
    setExporting(true);
    try {
      const canvas = canvasRef.current;
      const W = 1080;
      const H = 1920;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Dark gradient background
      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, "#0b0e18");
      bg.addColorStop(0.5, "#11162a");
      bg.addColorStop(1, "#07080d");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Gold & emerald glow orbs
      const orb1 = ctx.createRadialGradient(220, 340, 40, 220, 340, 480);
      orb1.addColorStop(0, "rgba(250, 204, 21, 0.28)");
      orb1.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = orb1;
      ctx.fillRect(0, 0, W, H);

      const orb2 = ctx.createRadialGradient(860, 1380, 40, 860, 1380, 520);
      orb2.addColorStop(0, "rgba(16, 185, 129, 0.24)");
      orb2.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = orb2;
      ctx.fillRect(0, 0, W, H);

      // Header
      ctx.textAlign = "center";
      ctx.fillStyle = "#FACC15";
      ctx.font = "900 32px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
      ctx.fillText(`THECINEMONTAGE WRAPPED • ${wrapped.year}`, W / 2, 160);

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "900 72px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
      ctx.fillText(wrapped.memberName, W / 2, 260);

      ctx.fillStyle = "#34D399";
      ctx.font = "800 36px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
      ctx.fillText(wrapped.persona.toUpperCase(), W / 2, 330);

      // 2x2 Big Stat Tiles
      const stats = [
        { label: "TITLES WATCHED", value: String(wrapped.totalTitles) },
        { label: "HOURS OF CINEMA", value: `${wrapped.totalHours}h` },
        {
          label: "AVG VERDICT",
          value:
            wrapped.averageScore !== null
              ? `${formatScore(wrapped.averageScore)}/5`
              : "—",
        },
        { label: "REVIEWS WRITTEN", value: String(wrapped.reviewCount) },
      ];

      stats.forEach((s, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const x = 90 + col * 465;
        const y = 430 + row * 255;
        ctx.fillStyle = "rgba(255,255,255,0.06)";
        ctx.beginPath();
        ctx.roundRect(x, y, 435, 220, 32);
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.12)";
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.textAlign = "left";
        ctx.fillStyle = "#A1A1AA";
        ctx.font = "800 22px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
        ctx.fillText(s.label, x + 36, y + 66);

        ctx.fillStyle = "#FFFFFF";
        ctx.font = "900 84px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
        ctx.fillText(s.value, x + 36, y + 170);
      });

      // Venue Split Box
      const vy = 980;
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.beginPath();
      ctx.roundRect(90, vy, 900, 230, 32);
      ctx.fill();
      ctx.textAlign = "left";
      ctx.fillStyle = "#FACC15";
      ctx.font = "800 24px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
      ctx.fillText("WHERE YOU WATCHED", 130, vy + 62);

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "900 44px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
      ctx.fillText(
        `IMAX: ${wrapped.venueCounts.IMAX}   •   Theater: ${wrapped.venueCounts.THEATER}   •   Couch: ${wrapped.venueCounts.COUCH}`,
        130,
        vy + 150
      );

      // Top Title + Genres
      const gy = 1260;
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.beginPath();
      ctx.roundRect(90, gy, 900, 340, 32);
      ctx.fill();

      ctx.fillStyle = "#A1A1AA";
      ctx.font = "800 24px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
      ctx.fillText("TOP RATED PICK OF THE YEAR", 130, gy + 66);

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "900 50px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
      ctx.fillText(
        wrapped.highestRatedTitle
          ? `${wrapped.highestRatedTitle.title} (${formatScore(
              wrapped.highestRatedTitle.score
            )}/5)`
          : "Keep logging your Watch Diary!",
        130,
        gy + 142
      );

      ctx.fillStyle = "#A1A1AA";
      ctx.font = "800 24px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
      ctx.fillText("TOP GENRES", 130, gy + 225);

      ctx.fillStyle = "#FACC15";
      ctx.font = "800 36px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
      ctx.fillText(
        wrapped.topGenres.length > 0
          ? wrapped.topGenres.map((g) => g.name).join("  •  ")
          : "Movies & TV Series",
        130,
        gy + 286
      );

      // Footer
      ctx.textAlign = "center";
      ctx.fillStyle = "#FACC15";
      ctx.font = "900 38px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
      ctx.fillText("thecinemontage.com", W / 2, H - 110);
      ctx.fillStyle = "#A1A1AA";
      ctx.font = "700 24px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
      ctx.fillText("100% Ad-Free Movie & TV Verdicts", W / 2, H - 64);

      const url = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.download = `thecinemontage-wrapped-${wrapped.year}.png`;
      link.href = url;
      link.click();
    } finally {
      setExporting(false);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center pt-20">
        <Loader2 className="h-7 w-7 animate-spin text-yellow-400" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 pt-28 pb-20 text-center space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-yellow-400/30 bg-yellow-400/10 text-yellow-400">
          <Lock className="h-7 w-7" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-white">
          Your Cinema Diary &amp; Wrapped
        </h1>
        <p className="text-sm text-zinc-400 leading-relaxed">
          Log every movie &amp; series you watch (IMAX, Theater, or Couch) and
          unlock your shareable yearly CineMontage Wrapped card.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <button
            type="button"
            onClick={() => openAuthModal("register")}
            className="flex-1 rounded-xl bg-yellow-400 py-3 text-sm font-black text-black hover:bg-yellow-300 transition cursor-pointer"
          >
            Create Free Account
          </button>
          <button
            type="button"
            onClick={() => openAuthModal("login")}
            className="flex-1 rounded-xl border border-white/15 bg-white/5 py-3 text-sm font-semibold text-white hover:bg-white/10 transition cursor-pointer"
          >
            Sign In
          </button>
        </div>
      </div>
    );
  }

  const loggedVenueTotal = wrapped
    ? wrapped.venueCounts.IMAX +
      wrapped.venueCounts.THEATER +
      wrapped.venueCounts.COUCH
    : 0;
  const totalVenue = Math.max(1, loggedVenueTotal);

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 pt-24 md:pt-32 pb-20 space-y-8">
      <canvas ref={canvasRef} className="hidden" />

      {/* Wrapped Hero */}
      <header className="relative overflow-hidden rounded-3xl border border-yellow-400/25 bg-gradient-to-br from-[#161a2c] via-[#101320] to-[#0a0c14] p-6 sm:p-9 shadow-2xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-yellow-400/35 bg-yellow-400/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.14em] text-yellow-300">
              <Sparkles className="h-3.5 w-3.5" />
              CineMontage Wrapped • {year}
            </span>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
              {wrapped?.memberName}&apos;s Year in Cinema
            </h1>
            {wrapped && (
              <p className="text-sm font-bold text-emerald-400">
                Cinema Persona: {wrapped.persona}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-xl border border-white/15 bg-[#080a10] p-1">
              {[currentYear, currentYear - 1].map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => setYear(y)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                    year === y
                      ? "bg-yellow-400 text-black"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  {y}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={!wrapped || exporting}
              onClick={handleDownloadWrappedCard}
              className="inline-flex items-center gap-2 rounded-xl bg-yellow-400 px-4 py-2.5 text-xs font-black text-black hover:bg-yellow-300 disabled:opacity-50 transition cursor-pointer shadow-lg shadow-yellow-400/20"
            >
              <Download className="h-4 w-4" />
              Download Wrapped Story Card
            </button>
          </div>
        </div>

        {/* 4 Core Stats */}
        {wrapped && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-2xl border border-white/10 bg-[#090b12]/80 p-4">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                <Film className="h-3.5 w-3.5 text-yellow-400" />
                Titles Watched
              </p>
              <p className="mt-1.5 text-3xl font-black text-white tabular-nums">
                {wrapped.totalTitles}
              </p>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                {wrapped.movieCount} Movies · {wrapped.seriesCount} Series
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#090b12]/80 p-4">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-emerald-400" />
                Hours of Cinema
              </p>
              <p className="mt-1.5 text-3xl font-black text-white tabular-nums">
                {wrapped.totalHours}h
              </p>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Pure ad-free screen time
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#090b12]/80 p-4">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                <Award className="h-3.5 w-3.5 text-amber-400" />
                Avg Verdict Given
              </p>
              <p className="mt-1.5 text-3xl font-black text-yellow-300 tabular-nums">
                {wrapped.averageScore !== null
                  ? `${formatScore(wrapped.averageScore)}/5`
                  : "—"}
              </p>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Across {wrapped.reviewCount} Room reviews
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#090b12]/80 p-4">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                <Ticket className="h-3.5 w-3.5 text-indigo-400" />
                IMAX &amp; Theater Split
              </p>
              <p className="mt-1.5 text-3xl font-black text-white tabular-nums">
                {loggedVenueTotal > 0
                  ? wrapped.venueCounts.IMAX + wrapped.venueCounts.THEATER
                  : "—"}
              </p>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                {loggedVenueTotal > 0
                  ? `${wrapped.venueCounts.IMAX} IMAX · ${wrapped.venueCounts.COUCH} Couch`
                  : "Log venues in Watch Diary"}
              </p>
            </div>
          </div>
        )}

        {/* Venue Breakdown Bar + Top Rated Pick */}
        {wrapped && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-white/10 bg-[#090b12]/80 p-5 space-y-4">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-zinc-400">
                Where You Watched ({year})
              </h2>
              {loggedVenueTotal === 0 ? (
                <p className="text-xs text-zinc-400 leading-relaxed rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3">
                  No Watch Diary venues logged for {year} yet. Imported reviews
                  aren&apos;t assumed to be home viewings — log any title in your{" "}
                  <strong className="text-zinc-200">Watch Diary</strong> to track
                  your IMAX, Theater &amp; Couch split.
                </p>
              ) : (
                <div className="space-y-3">
                  {[
                    {
                      label: "IMAX / Dolby / 4DX",
                      count: wrapped.venueCounts.IMAX,
                      bar: "bg-emerald-500",
                    },
                    {
                      label: "Regular Theater",
                      count: wrapped.venueCounts.THEATER,
                      bar: "bg-yellow-400",
                    },
                    {
                      label: "Couch / OTT Streaming",
                      count: wrapped.venueCounts.COUCH,
                      bar: "bg-indigo-500",
                    },
                  ].map((row) => (
                    <div key={row.label} className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="text-zinc-300">{row.label}</span>
                        <span className="text-white tabular-nums">
                          {row.count}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${row.bar}`}
                          style={{
                            width: `${Math.round((row.count / totalVenue) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {wrapped.topGenres.length > 0 && (
                <div className="pt-2 flex flex-wrap gap-1.5">
                  {wrapped.topGenres.map((g) => (
                    <span
                      key={g.name}
                      className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-bold text-zinc-200"
                    >
                      {g.name} ({g.count})
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#090b12]/80 p-5 flex flex-col justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-zinc-400 mb-3">
                Highest-Rated Title of {year}
              </h2>
              {wrapped.highestRatedTitle ? (
                <Link
                  href={`/title/${wrapped.highestRatedTitle.slug}`}
                  className="group flex items-center gap-4"
                >
                  <img
                    src={wrapped.highestRatedTitle.posterUrl}
                    alt={wrapped.highestRatedTitle.title}
                    className="h-28 w-20 rounded-xl object-cover border border-white/15 shrink-0 group-hover:scale-105 transition"
                  />
                  <div className="space-y-1.5 min-w-0">
                    <p className="text-lg font-black text-white group-hover:text-yellow-300 transition truncate">
                      {wrapped.highestRatedTitle.title}
                    </p>
                    <span
                      className={`inline-flex rounded-lg px-2.5 py-1 text-xs font-black tabular-nums ${wrapped.highestRatedTitle.verdict.scoreBgClass}`}
                    >
                      {formatScore(wrapped.highestRatedTitle.score)} / 5
                    </span>
                    <p
                      className={`text-xs font-bold ${wrapped.highestRatedTitle.verdict.accentText}`}
                    >
                      {wrapped.highestRatedTitle.verdict.message}
                    </p>
                  </div>
                </Link>
              ) : (
                <div className="py-6 text-sm text-zinc-400 space-y-2">
                  <p>
                    Log movies using the{" "}
                    <strong className="text-white">Watched</strong> button on
                    any title page to fill your Wrapped!
                  </p>
                  <Link
                    href="/explore"
                    className="inline-flex items-center gap-1 text-xs font-bold text-yellow-300 hover:underline"
                  >
                    Browse Catalog <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Full Watch Diary Timeline */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="h-5 w-1 rounded-full bg-yellow-400" />
            <h2 className="text-xl sm:text-2xl font-black text-white">
              My Watch Diary ({wrapped?.diaryTimeline.length ?? 0})
            </h2>
          </div>
          <Link
            href={`/member/${user.userId}`}
            className="text-xs font-bold text-yellow-300 hover:underline"
          >
            View My Public Profile →
          </Link>
        </div>

        {!wrapped || wrapped.diaryTimeline.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-[#10131d]/60 p-10 text-center space-y-2">
            <Tv className="mx-auto h-6 w-6 text-zinc-500" />
            <p className="text-base font-bold text-white">
              Your {year} Watch Diary is empty
            </p>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-md mx-auto">
              Open any movie or TV series and tap{" "}
              <strong className="text-yellow-300">Log Watched</strong> to record
              whether you watched it in IMAX, Theater, or on the Couch!
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {wrapped.diaryTimeline.map((entry) => {
              const vb = VENUE_BADGE[entry.venue] || VENUE_BADGE.COUCH;
              return (
                <div
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#10131d] p-4 hover:border-white/20 transition"
                >
                  <Link
                    href={`/title/${entry.title.slug}`}
                    className="flex items-center gap-3.5 min-w-0 flex-1 group"
                  >
                    <img
                      src={entry.title.posterUrl}
                      alt={entry.title.title}
                      className="h-16 w-11 rounded-lg object-cover border border-white/15 shrink-0"
                    />
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm sm:text-base font-extrabold text-white group-hover:text-yellow-300 transition truncate">
                        {entry.title.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {new Date(entry.watchedOn).toLocaleDateString(
                            "en-US",
                            { month: "short", day: "numeric", year: "numeric" }
                          )}
                        </span>
                        <span>•</span>
                        <span>{entry.title.language}</span>
                      </div>
                    </div>
                  </Link>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${vb.cls}`}
                    >
                      {vb.label}
                    </span>

                    {entry.myScore !== null && entry.myVerdict && (
                      <span
                        className={`rounded-lg px-2 py-1 text-xs font-black tabular-nums ${entry.myVerdict.scoreBgClass}`}
                      >
                        {formatScore(entry.myScore)}/5
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => handleRemoveDiary(entry.titleId)}
                      className="rounded-lg border border-white/10 p-1.5 text-zinc-500 hover:border-rose-500/40 hover:text-rose-400 transition cursor-pointer"
                      title="Remove from Watch Diary"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
