"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Award,
  CheckCircle2,
  XCircle,
  Clock,
  Sparkles,
  ArrowRight,
  X,
  BookOpen,
} from "lucide-react";
import { formatScore, getVerdict, type MediaType } from "@/lib/scoring";

export interface ParsedEditorialReview {
  headline: string | null;
  subhead: string | null;
  bodyParagraphs: string[];
  whatWorks: string | null;
  whatDoesnt: string | null;
  finalCall: string | null;
  readingMinutes: number;
}

function stripBulletPrefix(line: string): string {
  return line.replace(/^[\s•\-\*–—]+/, "").trim();
}

export function parseEditorialReview(raw: string): ParsedEditorialReview {
  const normalized = raw.replace(/\r\n/g, "\n").trim();
  const wordCount = normalized.split(/\s+/).filter(Boolean).length;
  const readingMinutes = Math.max(1, Math.round(wordCount / 210));

  const verdictHeadingRegex =
    /(?:^|\n)\s*(?:the\s+(?:founder'?s\s+cut|cinemontage)\s+verdict|verdict)\s*:?\s*(?:\n|$)/i;
  const verdictMatch = normalized.match(verdictHeadingRegex);

  let mainSection = normalized;
  let verdictSection = "";

  if (verdictMatch && verdictMatch.index !== undefined) {
    mainSection = normalized.slice(0, verdictMatch.index).trim();
    verdictSection = normalized
      .slice(verdictMatch.index + verdictMatch[0].length)
      .trim();
  }

  let whatWorks: string | null = null;
  let whatDoesnt: string | null = null;
  let finalCall: string | null = null;

  const extractLinesFrom = (block: string) => {
    const kept: string[] = [];
    for (const rawLine of block.split("\n")) {
      const line = stripBulletPrefix(rawLine);
      if (!line) continue;
      if (/^what\s+works\s*:/i.test(line)) {
        whatWorks = line.replace(/^what\s+works\s*:\s*/i, "").trim();
      } else if (/^what\s+doesn['’]?t\s*:/i.test(line)) {
        whatDoesnt = line.replace(/^what\s+doesn['’]?t\s*:\s*/i, "").trim();
      } else if (/^(?:final\s+call|final\s+rating|final\s+verdict)\s*:/i.test(line)) {
        finalCall = line
          .replace(/^(?:final\s+call|final\s+rating|final\s+verdict)\s*:\s*/i, "")
          .trim();
      } else {
        kept.push(rawLine);
      }
    }
    return kept.join("\n").trim();
  };

  if (verdictSection) {
    extractLinesFrom(verdictSection);
  } else {
    mainSection = extractLinesFrom(mainSection);
  }

  const rawParagraphs = mainSection
    .split(/\n\s*\n+/)
    .map((p) => p.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean);

  let headline: string | null = null;
  let subhead: string | null = null;
  let bodyParagraphs = rawParagraphs;

  if (rawParagraphs.length >= 2) {
    const first = rawParagraphs[0];
    const looksLikeHeadline =
      first.length <= 135 && !/[.!?]$/.test(first) && !/^"/.test(first);
    if (looksLikeHeadline) {
      headline = first;
      const rest = rawParagraphs.slice(1);
      if (
        rest.length >= 2 &&
        rest[0].length <= 230 &&
        rest[0].split(/[.!?]+/).filter(Boolean).length <= 2
      ) {
        subhead = rest[0];
        bodyParagraphs = rest.slice(1);
      } else {
        bodyParagraphs = rest;
      }
    }
  }

  return {
    headline,
    subhead,
    bodyParagraphs,
    whatWorks,
    whatDoesnt,
    finalCall,
    readingMinutes,
  };
}

interface FoundersCutReviewCardProps {
  reviewText: string;
  score: number;
  mediaType: MediaType;
  titleName: string;
  isClassic?: boolean;
  isOverallSeriesVerdict?: boolean;
  updatedAt?: string;
}

function formatEditorialDate(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function FoundersCutReviewCard({
  reviewText,
  score,
  mediaType,
  titleName,
  isClassic = false,
  isOverallSeriesVerdict = false,
  updatedAt,
}: FoundersCutReviewCardProps) {
  const [readerOpen, setReaderOpen] = useState(false);
  const formattedUpdated = formatEditorialDate(updatedAt);

  const parsed = parseEditorialReview(reviewText);
  const verdict = getVerdict(score, mediaType, { isClassic });
  const hasVerdictBreakdown = Boolean(
    parsed.whatWorks || parsed.whatDoesnt || parsed.finalCall
  );

  const cleanedFinalCallRaw = parsed.finalCall
    ? parsed.finalCall
        .replace(/^\d+(?:\.\d+)?\s*\/\s*5\s*[—–\-:]\s*/i, "")
        .trim()
    : null;

  // Never show a stale scale tagline from a different score tier!
  const KNOWN_SCALE_TAGLINES = new Set([
    "Go All Out — IMAX, Dolby, 3D or 4DX Only",
    "All-Time Must-Watch — Play It on Your Biggest Screen",
    "Grab Your Popcorn — Built for the Big Screen",
    "Grab Your Popcorn — Essential Big-TV Watch",
    "Theater or Couch — Works Great Either Way",
    "Solid Movie Night — Great on Any Screen",
    "Skip the Ticket — Save It for Couch Night",
    "Casual Couch Watch — Fine Background Pick",
    "Hard Pass — Protect Your Two Hours",
    "Drop Everything — Binge in 4K on Your Biggest TV",
    "Clear Your Schedule — Big-Screen Binge Worthy",
    "Easy Weekend Watch — TV or Tablet Ready",
    "Watch Only If You're Out of Shows",
    "Leave It on the Shelf — Total Skip",
  ]);
  const cleanedFinalCall =
    cleanedFinalCallRaw && KNOWN_SCALE_TAGLINES.has(cleanedFinalCallRaw)
      ? verdict.message
      : cleanedFinalCallRaw;

  const isLongReview =
    reviewText.trim().length > 260 ||
    parsed.bodyParagraphs.length > 1 ||
    hasVerdictBreakdown;

  const previewExcerpt =
    parsed.subhead || parsed.bodyParagraphs[0] || reviewText.trim();

  useEffect(() => {
    if (!readerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setReaderOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [readerOpen]);

  return (
    <>
      {/* Row 1: Compact Featured Critic Card (RT-inspired, flagship 1-review layout) */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="h-5 w-1 rounded-full bg-yellow-400" />
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              The Founder&apos;s Cut Review
            </h2>
            {isOverallSeriesVerdict && (
              <span className="rounded-full border border-yellow-400/35 bg-yellow-400/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-yellow-300">
                Overall Series Verdict
              </span>
            )}
          </div>
          {isLongReview && (
            <button
              type="button"
              onClick={() => setReaderOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-yellow-400/35 bg-yellow-400/10 px-3.5 py-1.5 text-xs font-extrabold text-yellow-300 hover:bg-yellow-400/20 transition cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Read Full Review
            </button>
          )}
        </div>

        <article
          onClick={() => {
            if (isLongReview) setReaderOpen(true);
          }}
          className={`group relative overflow-hidden rounded-2xl border border-yellow-400/25 bg-gradient-to-br from-[#141827] via-[#101320] to-[#0b0d15] shadow-xl transition ${
            isLongReview
              ? "cursor-pointer hover:border-yellow-400/50 hover:shadow-yellow-400/10"
              : ""
          }`}
        >
          <div className="h-1 w-full bg-gradient-to-r from-yellow-400 via-amber-500 to-transparent" />

          <div className="p-5 sm:p-7 space-y-4">
            {/* Critic Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link
                href="/founder"
                onClick={(e) => e.stopPropagation()}
                className="flex items-center gap-3 group/author"
              >
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-yellow-400/50 bg-black shadow-md shadow-yellow-400/20">
                  <img
                    src="/images/founders-sarvan-brothers.jpg"
                    alt="The Sarvan Brothers — Founders of theCineMontage"
                    className="h-full w-full object-cover object-top"
                  />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-extrabold text-white group-hover/author:text-yellow-300 transition">
                      The Sarvan Brothers
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-yellow-400/15 border border-yellow-400/30 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-yellow-300">
                      <Award className="h-2.5 w-2.5" />
                      Founders
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                    <span>
                      {isOverallSeriesVerdict
                        ? "By The Sarvan Brothers • Overall Series Verdict"
                        : "By The Sarvan Brothers • Official Verdict"}
                    </span>
                    {formattedUpdated && (
                      <>
                        <span>•</span>
                        <span>Published {formattedUpdated}</span>
                      </>
                    )}
                    <span>•</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {parsed.readingMinutes} min read
                    </span>
                  </p>
                </div>
              </Link>

              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-11 min-w-[54px] items-center justify-center rounded-xl px-3 text-base font-black tabular-nums shadow-md ${verdict.scoreBgClass}`}
                >
                  {formatScore(score)}
                  <span className="text-[11px] font-bold opacity-75 ml-0.5">
                    /5
                  </span>
                </div>
                <div className="hidden sm:block text-right">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400">
                    Verdict
                  </p>
                  <p className={`text-xs font-extrabold ${verdict.accentText}`}>
                    {verdict.shortTag}
                  </p>
                </div>
              </div>
            </div>

            {/* Headline + Compact Excerpt */}
            <div className="space-y-2.5">
              {parsed.headline && (
                <h3 className="text-lg sm:text-2xl font-black tracking-tight text-white leading-snug group-hover:text-yellow-100 transition">
                  {parsed.headline}
                </h3>
              )}
              <p
                className={`text-sm sm:text-[15px] text-zinc-300 leading-relaxed ${
                  isLongReview ? "line-clamp-3" : "whitespace-pre-line"
                }`}
              >
                {previewExcerpt}
              </p>
            </div>

            {/* Compact Footer Strip: Final Call + Read Full Review CTA */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
              {cleanedFinalCall ? (
                <p className="text-xs sm:text-sm font-semibold text-zinc-200 flex items-center gap-2 min-w-0">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-yellow-400" />
                  <span className="truncate sm:whitespace-normal">
                    &ldquo;{cleanedFinalCall}&rdquo;
                  </span>
                </p>
              ) : (
                <p className={`text-xs font-bold ${verdict.accentText}`}>
                  {verdict.message}
                </p>
              )}

              {isLongReview && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setReaderOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-yellow-300 hover:text-yellow-200 transition shrink-0 cursor-pointer"
                >
                  Go to Full Review
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </button>
              )}
            </div>
          </div>
        </article>
      </section>

      {/* Full Magazine Reader Modal */}
      {readerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-6"
          onClick={() => setReaderOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`Full review of ${titleName}`}
        >
          <div
            className="relative flex flex-col w-full max-w-3xl max-h-[90vh] rounded-3xl border border-yellow-400/25 bg-[#0d1019] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top gold accent */}
            <div className="h-1 w-full shrink-0 bg-gradient-to-r from-yellow-400 via-amber-500 to-yellow-400/20" />

            {/* Sticky Modal Header */}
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
                      The Founder&apos;s Cut •{" "}
                      {isOverallSeriesVerdict ? "Overall Series Verdict • " : ""}
                      {titleName}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-white truncate">
                    By The Sarvan Brothers
                    {formattedUpdated ? ` · Published ${formattedUpdated}` : ""} ·{" "}
                    {parsed.readingMinutes} min read
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <span
                  className={`rounded-lg border px-2.5 py-1 text-xs font-black tabular-nums ${verdict.badgeClass}`}
                >
                  {formatScore(score)} / 5
                </span>
                <button
                  type="button"
                  onClick={() => setReaderOpen(false)}
                  className="rounded-xl border border-white/10 bg-white/5 p-2 text-zinc-300 hover:bg-white/15 hover:text-white transition cursor-pointer"
                  aria-label="Close review reader"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Article Content */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-9 py-7 space-y-6">
              {parsed.headline && (
                <header className="space-y-3.5">
                  <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white leading-[1.18]">
                    {parsed.headline}
                  </h2>
                  {parsed.subhead && (
                    <p className="border-l-2 border-yellow-400/75 pl-4 text-base sm:text-lg font-medium text-zinc-300 leading-relaxed">
                      {parsed.subhead}
                    </p>
                  )}
                </header>
              )}

              {parsed.bodyParagraphs.length > 0 && (
                <div className="space-y-5 text-[15px] sm:text-[16px] leading-[1.82]">
                  {parsed.bodyParagraphs.map((paragraph, idx) => (
                    <p
                      key={idx}
                      className={
                        idx === 0 && parsed.headline
                          ? "text-zinc-100"
                          : "text-zinc-300"
                      }
                    >
                      {paragraph}
                    </p>
                  ))}
                </div>
              )}

              {/* IGN-Inspired Verdict Scorecard */}
              {hasVerdictBreakdown && (
                <div className="mt-6 rounded-2xl border border-white/12 bg-[#080a12] overflow-hidden shadow-xl">
                  <div className="flex items-center gap-2 border-b border-white/10 bg-white/[0.025] px-5 py-3">
                    <Sparkles className="h-3.5 w-3.5 text-yellow-400" />
                    <span className="text-xs font-black uppercase tracking-[0.14em] text-yellow-400">
                      The Founder&apos;s Cut Verdict — {titleName}
                      {isOverallSeriesVerdict ? " (Overall Series)" : ""}
                    </span>
                  </div>

                  {(parsed.whatWorks || parsed.whatDoesnt) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-white/10">
                      {parsed.whatWorks && (
                        <div className="p-5 bg-emerald-500/[0.045] space-y-2">
                          <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-400">
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                            What Works
                          </div>
                          <p className="text-sm text-zinc-200 leading-relaxed">
                            {parsed.whatWorks}
                          </p>
                        </div>
                      )}

                      {parsed.whatDoesnt && (
                        <div className="p-5 bg-rose-500/[0.045] space-y-2">
                          <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-rose-400">
                            <XCircle className="h-4 w-4 shrink-0" />
                            What Doesn&apos;t
                          </div>
                          <p className="text-sm text-zinc-200 leading-relaxed">
                            {parsed.whatDoesnt}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center gap-4 border-t border-white/10 bg-gradient-to-r from-white/[0.03] to-transparent p-5">
                    <div
                      className={`flex h-16 w-20 shrink-0 flex-col items-center justify-center rounded-2xl shadow-lg ${verdict.scoreBgClass}`}
                    >
                      <span className="text-2xl font-black leading-none tabular-nums">
                        {formatScore(score)}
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
                          className={`text-xs font-extrabold ${verdict.accentText}`}
                        >
                          • {verdict.message}
                        </span>
                      </div>
                      <p className="text-sm sm:text-base font-bold text-white leading-snug">
                        {cleanedFinalCall || verdict.message}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
