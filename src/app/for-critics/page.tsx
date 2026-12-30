import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Code2,
  ExternalLink,
  Globe2,
  Scale,
  ShieldCheck,
  Sparkles,
  Star,
  Upload,
  Zap,
} from "lucide-react";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const FOUNDING_COHORT_LIMIT = 25;

export const metadata: Metadata = {
  title: "For Critics — Claim Your Page in 60 Seconds | theCineMontage",
  description:
    "Bring your entire movie & TV review archive to theCineMontage in 60 seconds. Join our Founding 25 Approved Critics — 100% ad-free, 21-point stepped scale, and direct links back to your reviews.",
  alternates: { canonical: "/for-critics" },
};

export default async function ForCriticsPage() {
  const [totalTitles, approvedCriticCount, criticVerdictCount] =
    await Promise.all([
      prisma.title.count(),
      prisma.user.count({ where: { isCritic: true } }),
      prisma.roomReview.count({ where: { user: { isCritic: true } } }),
    ]);

  const spotsRemaining = Math.max(0, FOUNDING_COHORT_LIMIT - approvedCriticCount);

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 pt-28 md:pt-32 pb-20 space-y-12">
      {/* Hero */}
      <header className="relative overflow-hidden rounded-3xl border border-purple-400/30 bg-gradient-to-br from-[#19132e] via-[#101322] to-[#08090d] p-7 sm:p-11 shadow-2xl space-y-6">
        <div className="pointer-events-none absolute -top-28 -right-24 h-80 w-80 rounded-full bg-purple-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-yellow-400/10 blur-3xl" />

        <div className="relative space-y-5">
          {/* Founding 25 Live Counter Pill */}
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-2 rounded-full border border-purple-400/40 bg-purple-500/20 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-widest text-purple-200">
              <Star className="h-3.5 w-3.5 fill-purple-300 text-purple-200" />
              {spotsRemaining > 0
                ? `Founding ${FOUNDING_COHORT_LIMIT} Critics · ${spotsRemaining} of ${FOUNDING_COHORT_LIMIT} Spots Left`
                : `Approved Critics Panel · ${approvedCriticCount} Critics Live`}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-bold text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Free Forever · Merit-Based
            </span>
          </div>

          <div className="space-y-3 max-w-3xl">
            <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-[1.06]">
              Claim Your Critic Page — Your Entire Review Archive Live in{" "}
              <span className="text-yellow-400">60 Seconds.</span>
            </h1>
            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
              Tired of binary Fresh/Rotten flattening, ticket-seller conflicts,
              and corporate gatekeeping? Bring your website, Letterboxd,
              Substack, or YouTube film &amp; TV reviews to a 100% ad-free
              platform that respects nuance and sends readers straight back to
              your site.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/account#critic-apply"
              className="inline-flex items-center gap-2 rounded-full bg-yellow-400 px-6 py-3 text-xs sm:text-sm font-black text-black hover:bg-yellow-300 transition shadow-lg shadow-yellow-400/20"
            >
              <Zap className="h-4 w-4" />
              Claim Your Founding Spot
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/methodology#conversion"
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 py-3 text-xs sm:text-sm font-bold text-zinc-200 hover:border-purple-400/50 hover:text-white transition"
            >
              <Scale className="h-4 w-4 text-purple-300" />
              See Score Conversion &amp; Charter
            </Link>
          </div>
        </div>
      </header>

      {/* Live Proof Snapshot */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        {[
          {
            label: "Movies & TV Indexed",
            value: totalTitles.toLocaleString(),
            accent: "text-yellow-400",
          },
          {
            label: "Critic Verdicts Live",
            value: criticVerdictCount.toLocaleString(),
            accent: "text-purple-300",
          },
          {
            label: "Archive Import Time",
            value: "~60 sec",
            accent: "text-sky-300",
          },
          {
            label: "Fees, Ads or Paywalls",
            value: "$0",
            accent: "text-emerald-300",
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-white/10 bg-[#10131d] p-5 space-y-1.5"
          >
            <p
              className={`text-2xl sm:text-3xl font-black tabular-nums ${stat.accent}`}
            >
              {stat.value}
            </p>
            <p className="text-xs font-medium text-zinc-400">{stat.label}</p>
          </div>
        ))}
      </section>

      {/* 3-Step Flow */}
      <section className="space-y-4">
        <div className="space-y-1">
          <p className="text-[11px] font-extrabold uppercase tracking-widest text-purple-300">
            Zero Friction · Simple Setup
          </p>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            How It Works in 3 Steps
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              step: "01",
              icon: Clock,
              title: "Apply in 1 Minute",
              body: "Sign in with your email and drop your website, Substack, Letterboxd, or YouTube channel link. We verify ownership personally and approve quickly — no bureaucratic hoops.",
            },
            {
              step: "02",
              icon: Upload,
              title: "Import Your Archive in 60s",
              body: "Point our built-in Website Importer at your publication or upload a Letterboxd / IMDb CSV export. Scores convert transparently to our 21-point scale, and you can adjust any verdict anytime.",
            },
            {
              step: "03",
              icon: ExternalLink,
              title: "Drive Readers Back to You",
              body: "Every verdict features a direct Read Full Review ↗ button to your site, 1-click HD Verdict Cards for X & Instagram, and a live embeddable Critic Badge for your website sidebar.",
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-2xl border border-white/10 bg-[#10131d] p-5 sm:p-6 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-purple-400/30 bg-purple-500/15 text-purple-200">
                  <item.icon className="h-4 w-4" />
                </span>
                <span className="text-xs font-black text-zinc-600 tabular-nums">
                  STEP {item.step}
                </span>
              </div>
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

      {/* Why Independent Critics Choose theCineMontage */}
      <section className="space-y-4">
        <div className="space-y-1">
          <p className="text-[11px] font-extrabold uppercase tracking-widest text-yellow-400">
            Built For Real Film &amp; TV Criticism
          </p>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            Why Critics Are Joining Our Founding Panel
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            {
              icon: Sparkles,
              accent: "text-yellow-400",
              title: "Nuanced 21-Point Scale (Not Binary Fresh/Rotten)",
              body: "A mixed 3.0/5 isn't collapsed into a 5.0/5 masterpiece. Every score maps to a clear where-to-watch verdict — from IMAX must-see to couch night or hard pass.",
            },
            {
              icon: ShieldCheck,
              accent: "text-purple-400",
              title: "Dedicated Critics Pillar — Zero Review-Bombing",
              body: "Approved Critics sit on their own purple score pillar beside The Founder's Cut and The Room. Audience brigading can never move your Critics Score.",
            },
            {
              icon: Globe2,
              accent: "text-sky-400",
              title: "Global & Regional Voices Welcome",
              body: "Independent critics across the US, UK, India, and worldwide — covering Hollywood, Bollywood, South Indian, Korean, Japanese, and indie cinema — all get equal visibility.",
            },
            {
              icon: Award,
              accent: "text-emerald-400",
              title: "Full Identity Freedom & Early Screening Access",
              body: "Publish under your personal name or your outlet name, link all your platforms, post early press-screening verdicts on upcoming releases, and rate TV shows season by season.",
            },
            {
              icon: Code2,
              accent: "text-amber-300",
              title: "Live Embeddable Critic Badge + Share Cards",
              body: "Every Approved Critic profile includes a copy-paste live SVG badge for your website or Substack, plus 1-click HD Verdict Cards tailored for X, Bluesky, and Instagram Stories.",
            },
            {
              icon: CheckCircle2,
              accent: "text-rose-300",
              title: "100% Independent — $0 Ticket Commission",
              body: "No studio funding, no ad pop-ups, and no Fandango-style ticket conflicts. Read our full public Independence Charter anytime.",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-white/10 bg-[#10131d] p-5 space-y-2"
            >
              <item.icon className={`h-5 w-5 ${item.accent}`} />
              <h3 className="text-sm sm:text-base font-extrabold text-white">
                {item.title}
              </h3>
              <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Founding 25 Perks Box */}
      <section className="rounded-3xl border border-purple-400/30 bg-gradient-to-br from-purple-500/12 via-[#121526] to-[#0b0d16] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-400/40 bg-purple-500/20 px-3 py-1 text-[10px] font-extrabold uppercase tracking-widest text-purple-200">
            <Star className="h-3 w-3 fill-purple-300" />
            Founding 25 Cohort
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-white">
            {spotsRemaining > 0
              ? `Only ${spotsRemaining} Founding Critic spots left.`
              : "Apply to Join Our Accredited Roster."}
          </h2>
          <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
            Our first 25 Approved Critics lock in permanent{" "}
            <strong className="text-white">#1–#25 Founding Roster numbers</strong>{" "}
            on our public directory, priority title additions when importing
            their archive, and a direct line to The Sarvan Brothers as we build
            new critic tools.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row md:flex-col gap-2.5 shrink-0">
          <Link
            href="/account#critic-apply"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-yellow-400 px-6 py-3 text-xs sm:text-sm font-black text-black hover:bg-yellow-300 transition"
          >
            Apply Now
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/critics"
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-xs font-bold text-zinc-200 hover:text-white transition"
          >
            Meet Current Critics ({approvedCriticCount})
          </Link>
        </div>
      </section>
    </div>
  );
}
