import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  EyeOff,
  Scale,
  ShieldCheck,
  Sparkles,
  Star,
  Ticket,
  Users,
} from "lucide-react";
import { STEPPED_SCALE, formatScore } from "@/lib/scoring";

export const metadata: Metadata = {
  title: "Methodology & Independence Charter | theCineMontage",
  description:
    "How theCineMontage stays 100% ad-free with $0 studio funding and $0 ticket commission, plus our 21-point stepped scale, rounding rule, and transparent critic score conversion table.",
  alternates: { canonical: "/methodology" },
};

const VERDICT_BANDS = [
  {
    band: "4.0+",
    color: "text-emerald-300 border-emerald-400/35 bg-emerald-500/10",
    theatrical: "Go All Out — IMAX, Dolby, 3D or 4DX Only",
    classic: "All-Time Must-Watch — Play It on Your Biggest Screen",
    tv: "All-Time Must-Binge — Drop Everything and Start Tonight",
  },
  {
    band: "3.5+",
    color: "text-lime-300 border-lime-400/35 bg-lime-500/10",
    theatrical: "Grab Your Popcorn — Made for the Big Screen",
    classic: "Grab Your Popcorn — Essential Big-TV Watch",
    tv: "Queue It Immediately — Worth Every Episode",
  },
  {
    band: "3.0+",
    color: "text-amber-300 border-amber-400/35 bg-amber-500/10",
    theatrical: "Theater or Couch — Good Either Way",
    classic: "Solid Movie Night — Great on Any Screen",
    tv: "Solid Weekend Watch — Easy Couch Binge",
  },
  {
    band: "2.0+",
    color: "text-orange-300 border-orange-400/35 bg-orange-500/10",
    theatrical: "Skip the Ticket — Fine for a Casual Couch Night",
    classic: "Casual Couch Watch — Fine Background Pick",
    tv: "Casual Background Watch — Skip If You Have Better Options",
  },
  {
    band: "Below 2.0",
    color: "text-rose-300 border-rose-400/35 bg-rose-500/10",
    theatrical: "Hard Pass — Protect Your Time & Wallet",
    classic: "Hard Pass — Protect Your Two Hours",
    tv: "Hard Pass — Don't Commit Your Evenings",
  },
] as const;

const LETTER_GRADE_MAP = [
  { grade: "A+", score: "5" },
  { grade: "A", score: "4.5" },
  { grade: "A-", score: "4" },
  { grade: "B+", score: "3.7" },
  { grade: "B", score: "3.5" },
  { grade: "B-", score: "3" },
  { grade: "C+", score: "2.7" },
  { grade: "C", score: "2.5" },
  { grade: "C-", score: "2" },
  { grade: "D+", score: "1.7" },
  { grade: "D", score: "1.3" },
  { grade: "D-", score: "1" },
  { grade: "F", score: "0.5" },
] as const;

const NUMERIC_CONVERSION_ROWS = [
  {
    system: "5-Star Scale (/5, half-stars)",
    formula: "Direct 1:1 snap to stepped scale",
    examples: "5.0 → 5 · 4.5 → 4.5 · 4.0 → 4 · 3.5 → 3.5 · 2.5 → 2.5 · 1.5 → 1.5",
  },
  {
    system: "10-Point Scale (/10)",
    formula: "score ÷ 2, snapped to nearest step",
    examples: "10 → 5 · 9 → 4.5 · 8.5 → 4.3 · 8 → 4 · 7.5 → 3.7 · 7 → 3.5 · 6 → 3 · 5 → 2.5",
  },
  {
    system: "4-Star Newspaper Scale (/4)",
    formula: "(score ÷ 4) × 5, snapped to nearest step",
    examples: "4/4 → 5 · 3.5/4 → 4.5 · 3/4 → 3.7 · 2.5/4 → 3 · 2/4 → 2.5 · 1.5/4 → 2 · 1/4 → 1.3",
  },
  {
    system: "Percentage / 100-Point Scale",
    formula: "score ÷ 20, snapped to nearest step",
    examples: "100% → 5 · 90% → 4.5 · 85% → 4.3 · 80% → 4 · 70% → 3.5 · 60% → 3 · 50% → 2.5",
  },
] as const;

export default function MethodologyPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 pt-28 md:pt-32 pb-20 space-y-12">
      {/* Hero */}
      <header className="relative overflow-hidden rounded-3xl border border-yellow-400/25 bg-gradient-to-br from-[#161926] via-[#101320] to-[#08090d] p-7 sm:p-10 shadow-2xl space-y-5">
        <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-yellow-400/12 blur-3xl" />

        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-widest text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          Independence Charter &amp; Methodology
        </span>

        <div className="space-y-3 max-w-3xl">
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-[1.08]">
            How We Score — and Why You Can Trust It.
          </h1>
          <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
            Most major review sites are owned by ticket sellers, streaming
            giants, or ad networks. <strong className="text-white">theCineMontage</strong>{" "}
            is built and owned independently by{" "}
            <Link
              href="/founder"
              className="font-bold text-yellow-300 hover:text-yellow-200 underline underline-offset-2"
            >
              The Sarvan Brothers
            </Link>{" "}
            with a single rule: tell you honestly whether a movie or series is
            worth your money and time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-1.5 text-emerald-300">
            <EyeOff className="h-3.5 w-3.5" />
            100% Ad-Free
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-yellow-400/30 bg-yellow-400/10 px-3.5 py-1.5 text-yellow-200">
            <Ticket className="h-3.5 w-3.5" />
            $0 Ticket Commission
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-400/30 bg-purple-500/10 px-3.5 py-1.5 text-purple-200">
            <Scale className="h-3.5 w-3.5" />
            $0 Studio Money
          </span>
        </div>
      </header>

      {/* Section 1: Independence Charter */}
      <section id="charter" className="space-y-4">
        <div className="space-y-1">
          <p className="text-[11px] font-extrabold uppercase tracking-widest text-yellow-400">
            Part 1 · Our Public Promise
          </p>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            The Independence Charter
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            {
              icon: Ticket,
              accent: "text-yellow-400",
              title: "No Ticket-Seller Conflict of Interest",
              body: "We don't sell movie tickets or collect affiliate commissions on Find Theater links. When a theatrical release isn't worth a $20 ticket, our verdict says Skip the Ticket — with zero financial incentive to soften it.",
            },
            {
              icon: EyeOff,
              accent: "text-emerald-400",
              title: "No Ads, No Studio Sponsorships, No Boosts",
              body: "Studios, networks, and distributors cannot buy banner ads, featured placement, or higher visibility on theCineMontage. Every homepage spotlight and verdict rail is driven purely by scores and release schedules.",
            },
            {
              icon: ShieldCheck,
              accent: "text-purple-400",
              title: "Verified Humans, Merit-Based Critics",
              body: "Approved Critics are vetted personally by The Sarvan Brothers and verified against their real publication, blog, Letterboxd, or YouTube channel before approval to prevent impersonation. Approval is always free and merit-based.",
            },
            {
              icon: Users,
              accent: "text-sky-400",
              title: "Three Permanently Separated Score Pillars",
              body: "The Founder's Cut, Approved Critics, and The Room are displayed side-by-side and never blended into one opaque number. Audience review-bombing can never contaminate Approved Critics or The Founder's Cut.",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-white/10 bg-[#10131d] p-5 sm:p-6 space-y-2.5"
            >
              <item.icon className={`h-5 w-5 ${item.accent}`} />
              <h3 className="text-base font-extrabold text-white">
                {item.title}
              </h3>
              <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Section 2: 21-Point Stepped Scale & Rounding Rule */}
      <section id="scale" className="space-y-5">
        <div className="space-y-1">
          <p className="text-[11px] font-extrabold uppercase tracking-widest text-yellow-400">
            Part 2 · Scoring &amp; Averages
          </p>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            The 21-Point Stepped Scale &amp; Rounding Rule
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-3xl leading-relaxed">
            Binary &ldquo;Fresh vs. Rotten&rdquo; percentages flatten a 3/5
            average movie and a 5/5 masterpiece into the same green checkmark.
            Instead, every verdict on theCineMontage uses our exact 21-step
            scale from <strong className="text-white">0</strong> to{" "}
            <strong className="text-white">5</strong>:
          </p>
        </div>

        {/* All 21 Steps Visual Strip */}
        <div className="rounded-2xl border border-white/10 bg-[#10131d] p-5 space-y-3">
          <p className="text-[11px] font-extrabold uppercase tracking-widest text-zinc-500">
            All 21 Valid Steps
          </p>
          <div className="flex flex-wrap gap-1.5">
            {STEPPED_SCALE.map((step) => {
              const tierColor =
                step >= 4
                  ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
                  : step >= 3.5
                    ? "border-lime-400/35 bg-lime-500/15 text-lime-200"
                    : step >= 3
                      ? "border-amber-400/35 bg-amber-500/15 text-amber-200"
                      : step >= 2
                        ? "border-orange-400/35 bg-orange-500/15 text-orange-200"
                        : "border-rose-400/35 bg-rose-500/15 text-rose-200";
              return (
                <span
                  key={step}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-black tabular-nums ${tierColor}`}
                >
                  {formatScore(step)}
                </span>
              );
            })}
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed pt-1">
            <strong className="text-white">How averages round:</strong> When
            multiple Approved Critics or Room members rate a title, we compute
            the exact arithmetic mean and snap it to the nearest valid step on
            the 21-point scale (equidistant ties break upward, e.g.{" "}
            <span className="font-mono text-zinc-200">3.75 → 4.0</span>). That
            ensures every displayed score maps cleanly to a verdict tier — with
            the sample size <span className="font-mono text-zinc-200">(n)</span>{" "}
            always shown right next to it so you immediately know whether an
            average is from 1 review or 50.
          </p>
        </div>

        {/* Verdict Thresholds Table */}
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#10131d]">
          <div className="border-b border-white/10 bg-white/[0.03] px-5 py-3.5">
            <h3 className="text-sm font-extrabold text-white">
              Verdict Thresholds (Theatrical Movies vs. Catalog Classics vs. TV Series)
            </h3>
          </div>
          <div className="divide-y divide-white/10">
            {VERDICT_BANDS.map((row) => (
              <div
                key={row.band}
                className="grid grid-cols-1 md:grid-cols-12 gap-3 px-5 py-4 items-start"
              >
                <div className="md:col-span-2">
                  <span
                    className={`inline-flex rounded-lg border px-2.5 py-1 text-xs font-black tabular-nums ${row.color}`}
                  >
                    {row.band}
                  </span>
                </div>
                <div className="md:col-span-10 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500">
                      Recent / In Theaters
                    </p>
                    <p className="mt-0.5 font-semibold text-zinc-200">
                      {row.theatrical}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500">
                      Catalog Classic (2+ Yrs)
                    </p>
                    <p className="mt-0.5 font-semibold text-zinc-200">
                      {row.classic}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500">
                      TV Series
                    </p>
                    <p className="mt-0.5 font-semibold text-zinc-200">
                      {row.tv}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 3: Critic Score Conversion Transparency Table */}
      <section id="conversion" className="space-y-5">
        <div className="space-y-1">
          <p className="text-[11px] font-extrabold uppercase tracking-widest text-purple-300">
            Part 3 · Critic Importer Transparency
          </p>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            How Critic Ratings Convert to Our 0–5 Scale
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-3xl leading-relaxed">
            When an Approved Critic imports their existing review archive from
            their own website, Letterboxd, or IMDb CSV, our importer detects
            their original rating scale and converts it transparently using the
            exact rules below.{" "}
            <strong className="text-white">
              Critics can review and adjust any converted score
            </strong>{" "}
            before publishing or anytime afterward.
          </p>
        </div>

        {/* Numeric Scales */}
        <div className="overflow-hidden rounded-2xl border border-purple-400/20 bg-[#10131d]">
          <div className="border-b border-white/10 bg-purple-500/[0.06] px-5 py-3.5">
            <h3 className="text-sm font-extrabold text-white">
              Star, 10-Point, 4-Star &amp; Percentage Scales
            </h3>
          </div>
          <div className="divide-y divide-white/10">
            {NUMERIC_CONVERSION_ROWS.map((row) => (
              <div
                key={row.system}
                className="grid grid-cols-1 md:grid-cols-12 gap-2.5 px-5 py-4 text-xs"
              >
                <div className="md:col-span-3 font-extrabold text-white">
                  {row.system}
                </div>
                <div className="md:col-span-3 font-semibold text-purple-200">
                  {row.formula}
                </div>
                <div className="md:col-span-6 text-zinc-400 font-mono text-[11px] leading-relaxed">
                  {row.examples}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Letter Grades */}
        <div className="rounded-2xl border border-purple-400/20 bg-[#10131d] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-white">
              Letter Grade Mapping (A+ to F)
            </h3>
            <span className="text-[11px] font-semibold text-zinc-400">
              Exact mapping used by our Website &amp; CSV Importer
            </span>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 gap-2">
            {LETTER_GRADE_MAP.map((item) => (
              <div
                key={item.grade}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0a0d16] px-3 py-2 text-xs"
              >
                <span className="font-black text-purple-300">{item.grade}</span>
                <span className="text-zinc-500">→</span>
                <span className="font-black text-white tabular-nums">
                  {item.score}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Copyright & Link-Back Policy */}
        <div className="rounded-2xl border border-emerald-400/20 bg-emerald-500/[0.05] p-5 flex items-start gap-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs sm:text-sm text-zinc-300 leading-relaxed">
            <p className="font-extrabold text-white">
              Critics always own their writing — we send readers back to their site.
            </p>
            <p>
              Imported verdicts display the critic&apos;s score, a short excerpt
              they approve, and a direct{" "}
              <strong className="text-purple-200">Read Full Review ↗</strong>{" "}
              button linking straight back to the critic&apos;s original article
              or video. We never scrape or republish full articles without
              permission.
            </p>
          </div>
        </div>
      </section>

      {/* Bottom CTA Strip */}
      <section className="rounded-3xl border border-white/10 bg-[#10131d] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <p className="text-[11px] font-extrabold uppercase tracking-widest text-purple-300 flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" />
            Built for Independent Critics &amp; Film Lovers
          </p>
          <h2 className="text-lg sm:text-xl font-black text-white">
            Want to bring your review archive to theCineMontage?
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400">
            Import your website or Letterboxd/IMDb history in 60 seconds and
            claim one of our Founding 25 Critic spots.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            href="/for-critics"
            className="inline-flex items-center gap-1.5 rounded-full bg-purple-500 px-5 py-2.5 text-xs sm:text-sm font-black text-white hover:bg-purple-400 transition"
          >
            <Star className="h-4 w-4 fill-white" />
            For Critics
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/critics/code-of-conduct"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2.5 text-xs sm:text-sm font-bold text-zinc-200 hover:text-white transition"
          >
            <Award className="h-4 w-4 text-yellow-400" />
            Code of Conduct
          </Link>
        </div>
      </section>
    </div>
  );
}
