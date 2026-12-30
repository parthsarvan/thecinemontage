"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  Check,
  X,
  Minus,
  ShieldCheck,
  Globe,
  BellRing,
  Image as ImageIcon,
  Users,
  Calendar,
  Smartphone,
  ArrowRight,
  Award,
  EyeOff,
} from "lucide-react";
import { useAuth } from "./AuthProvider";
import { AppStoreBadge } from "./AppStoreBadge";

type CellValue =
  | { kind: "yes"; note?: string }
  | { kind: "partial"; label: string }
  | { kind: "no"; note?: string };

interface ComparisonRow {
  feature: string;
  subtitle: string;
  cinemontage: CellValue;
  others: CellValue[];
}

const GLOBAL_PLATFORMS = [
  "IMDb",
  "Rotten Tomatoes",
  "IGN",
  "Letterboxd",
  "Trakt",
];

const GLOBAL_ROWS: ComparisonRow[] = [
  {
    feature: "100% Ad-Free (No Paywall)",
    subtitle: "Zero banners, pop-ups, auto-play video ads, or paid ad-removal tiers",
    cinemontage: { kind: "yes", note: "Free & Ad-Free" },
    others: [
      { kind: "no" },
      { kind: "no" },
      { kind: "no" },
      { kind: "partial", label: "Paid Pro" },
      { kind: "partial", label: "Paid VIP" },
    ],
  },
  {
    feature: "Movies & TV Series Together",
    subtitle: "Unified catalog, three-tier scores, per-season reviews, trailers & watchlists",
    cinemontage: { kind: "yes" },
    others: [
      { kind: "yes" },
      { kind: "yes" },
      { kind: "yes" },
      { kind: "partial", label: "Movies Primary" },
      { kind: "yes" },
    ],
  },
  {
    feature: "Where-to-Watch Verdict Scale",
    subtitle: "Answers IMAX vs. Theater vs. Couch vs. Skip — not just vague %",
    cinemontage: { kind: "yes", note: "21-Point Scale" },
    others: [
      { kind: "no" },
      { kind: "no" },
      { kind: "no" },
      { kind: "no" },
      { kind: "no" },
    ],
  },
  {
    feature: "Curated Global Cinema Discovery",
    subtitle: "Hollywood, Bollywood, South Indian & Korean/Japanese as first-class",
    cinemontage: { kind: "yes" },
    others: [
      { kind: "partial", label: "US-Led Home" },
      { kind: "partial", label: "Hollywood Heavy" },
      { kind: "partial", label: "Hollywood Heavy" },
      { kind: "partial", label: "Indie / West" },
      { kind: "partial", label: "Partial" },
    ],
  },
  {
    feature: "10-Second Tonight's Pick Finder",
    subtitle: "Filter by Streaming Platform + Cinema + Mood + Min Verdict + Shuffle",
    cinemontage: { kind: "yes" },
    others: [
      { kind: "partial", label: "Basic Filters" },
      { kind: "partial", label: "Browse Only" },
      { kind: "no" },
      { kind: "partial", label: "Pro Filter" },
      { kind: "partial", label: "VIP Filter" },
    ],
  },
  {
    feature: "Zero-Spoiler Verdict-Drop Push Alerts",
    subtitle: "Native iOS & Android lock-screen alerts the instant a verdict drops",
    cinemontage: { kind: "yes" },
    others: [
      { kind: "no" },
      { kind: "no" },
      { kind: "no" },
      { kind: "no" },
      { kind: "partial", label: "Air Dates" },
    ],
  },
  {
    feature: "Taste Match % + Follow & Block",
    subtitle: "Compatibility % with reviewers, remove followers & block unwanted users",
    cinemontage: { kind: "yes" },
    others: [
      { kind: "no" },
      { kind: "partial", label: "Follow Only" },
      { kind: "no" },
      { kind: "partial", label: "Follow & Block" },
      { kind: "partial", label: "Follow Only" },
    ],
  },
  {
    feature: "1-Tap Shareable Story Verdict Cards",
    subtitle: "HD 9:16 Instagram Story & 1:1 X cards with your score & poster",
    cinemontage: { kind: "yes" },
    others: [
      { kind: "no" },
      { kind: "no" },
      { kind: "no" },
      { kind: "partial", label: "Basic Card" },
      { kind: "no" },
    ],
  },
  {
    feature: "Watch Diary (IMAX/Couch) + Free Wrapped",
    subtitle: "Log where you watched & export your yearly CineMontage Wrapped card",
    cinemontage: { kind: "yes", note: "Free" },
    others: [
      { kind: "partial", label: "Ratings List" },
      { kind: "no" },
      { kind: "no" },
      { kind: "partial", label: "Diary & Year Review" },
      { kind: "partial", label: "History / VIP Stats" },
    ],
  },
];

const INDIAN_PLATFORMS = [
  "Moctale",
  "Times of India",
  "Indian Express",
  "Bollywood Hungama",
];

const INDIAN_ROWS: ComparisonRow[] = [
  {
    feature: "100% Ad-Free & Zero Pop-Ups",
    subtitle: "Calm dark-cinema UI without banner ads, pop-ups, or auto-play video clips",
    cinemontage: { kind: "yes", note: "Zero Ads" },
    others: [
      { kind: "yes", note: "Clean UI" },
      { kind: "no" },
      { kind: "no" },
      { kind: "no" },
    ],
  },
  {
    feature: "Actionable Where-to-Watch Scale",
    subtitle: "5-tier color verdicts: IMAX/Dolby, Big Screen, Theater/Couch, OTT, Skip",
    cinemontage: { kind: "yes", note: "21-Point Scale" },
    others: [
      { kind: "partial", label: "Tag Scale" },
      { kind: "no" },
      { kind: "no" },
      { kind: "no" },
    ],
  },
  {
    feature: "Hollywood + Bollywood + South + K/J",
    subtitle: "All major cinema industries together with unified metadata & trailers",
    cinemontage: { kind: "yes" },
    others: [
      { kind: "yes" },
      { kind: "partial", label: "Article Style" },
      { kind: "partial", label: "Article Style" },
      { kind: "partial", label: "Bollywood Focus" },
    ],
  },
  {
    feature: "Three Perspectives (Founder + Critics + Room)",
    subtitle: "The Founder's Cut, isolated Approved Critics (★), and verified members in The Room",
    cinemontage: { kind: "yes" },
    others: [
      { kind: "partial", label: "Community" },
      { kind: "partial", label: "Editorial" },
      { kind: "partial", label: "Editorial" },
      { kind: "partial", label: "Editorial" },
    ],
  },
  {
    feature: "10-Second Tonight's Pick Finder",
    subtitle: "Instant streaming platform + mood + language + score recommendation engine",
    cinemontage: { kind: "yes" },
    others: [
      { kind: "no" },
      { kind: "no" },
      { kind: "no" },
      { kind: "no" },
    ],
  },
  {
    feature: "Zero-Spoiler Verdict-Drop Push Alerts",
    subtitle: "Native iOS & Android lock-screen alerts when an upcoming review goes live",
    cinemontage: { kind: "yes" },
    others: [
      { kind: "no" },
      { kind: "partial", label: "News Alerts" },
      { kind: "partial", label: "News Alerts" },
      { kind: "no" },
    ],
  },
  {
    feature: "Taste Match % + Follow & Block Controls",
    subtitle: "See Taste Match % with any member, manage followers & block trolls",
    cinemontage: { kind: "yes" },
    others: [
      { kind: "partial", label: "Clubs" },
      { kind: "no" },
      { kind: "no" },
      { kind: "no" },
    ],
  },
  {
    feature: "1-Tap HD Verdict Story Cards",
    subtitle: "Download & share 9:16 Instagram Story / WhatsApp Status cards in 1 tap",
    cinemontage: { kind: "yes" },
    others: [
      { kind: "no" },
      { kind: "no" },
      { kind: "no" },
      { kind: "no" },
    ],
  },
  {
    feature: "Watch Diary + Yearly Wrapped + Native iOS App",
    subtitle: "Log IMAX/Theater/Couch watches + live native iOS app (Android & Vision Pro coming soon)",
    cinemontage: { kind: "yes" },
    others: [
      { kind: "no" },
      { kind: "no" },
      { kind: "no" },
      { kind: "no" },
    ],
  },
];

const COLOR_TIERS = [
  {
    range: "4.0+",
    tag: "IMAX / Dolby / 4K Must-Watch",
    movieMsg: "Go All Out — IMAX, Dolby, 3D or 4DX Only",
    seriesMsg: "Drop Everything — Binge in 4K on Your Biggest TV",
    badge: "bg-emerald-800 text-white border-emerald-500/60",
    ring: "border-emerald-500/35 bg-emerald-950/25",
    accent: "text-emerald-300",
  },
  {
    range: "3.5+",
    tag: "Big Screen Recommended",
    movieMsg: "Grab Your Popcorn — Built for the Big Screen",
    seriesMsg: "Clear Your Schedule — Big-Screen Binge Worthy",
    badge: "bg-lime-400 text-black border-lime-300",
    ring: "border-lime-400/35 bg-lime-950/20",
    accent: "text-lime-300",
  },
  {
    range: "3.0+",
    tag: "Theater / Home Flex",
    movieMsg: "Theater or Couch — Works Great Either Way",
    seriesMsg: "Easy Weekend Watch — TV or Tablet Ready",
    badge: "bg-yellow-400 text-black border-yellow-300",
    ring: "border-yellow-400/35 bg-yellow-950/20",
    accent: "text-yellow-300",
  },
  {
    range: "2.0+",
    tag: "Wait for OTT / Couch",
    movieMsg: "Skip the Ticket — Save It for Couch Night",
    seriesMsg: "Watch Only If You're Out of Shows",
    badge: "bg-orange-400 text-black border-orange-300",
    ring: "border-orange-400/35 bg-orange-950/20",
    accent: "text-orange-300",
  },
  {
    range: "Below 2.0",
    tag: "Hard Pass",
    movieMsg: "Hard Pass — Protect Your Two Hours",
    seriesMsg: "Leave It on the Shelf — Total Skip",
    badge: "bg-red-700 text-white border-red-500/60",
    ring: "border-red-500/35 bg-red-950/25",
    accent: "text-red-300",
  },
];

function RenderCell({
  cell,
  highlight = false,
}: {
  cell: CellValue;
  highlight?: boolean;
}) {
  if (cell.kind === "yes") {
    return (
      <div className="flex flex-col items-center justify-center gap-1">
        <span
          className={`inline-flex h-7 w-7 items-center justify-center rounded-full ${
            highlight
              ? "bg-emerald-500 text-black shadow-md shadow-emerald-500/25"
              : "bg-emerald-500/20 text-emerald-300 border border-emerald-400/30"
          }`}
        >
          <Check className="h-4 w-4 stroke-[3]" />
        </span>
        {cell.note && (
          <span
            className={`text-[10px] font-extrabold uppercase tracking-wider ${
              highlight ? "text-yellow-300" : "text-zinc-400"
            }`}
          >
            {cell.note}
          </span>
        )}
      </div>
    );
  }
  if (cell.kind === "partial") {
    return (
      <div className="flex flex-col items-center justify-center gap-1">
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/8 text-zinc-400">
          <Minus className="h-3.5 w-3.5" />
        </span>
        <span className="text-[10px] font-semibold text-zinc-400 text-center leading-tight">
          {cell.label}
        </span>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center justify-center">
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-red-500/15 text-red-500 border border-red-500/25">
        <X className="h-3.5 w-3.5 stroke-[2.5]" />
      </span>
    </div>
  );
}

export interface WhyPlatformStats {
  totalTitles: number;
  criticCount: number;
  criticVerdictCount: number;
  roomVerdictCount: number;
}

export function WhyCineMontageClient({
  stats,
}: {
  stats?: WhyPlatformStats;
}) {
  const { user, openAuthModal } = useAuth();
  const [tableTab, setTableTab] = useState<"global" | "indian">("global");

  const activePlatforms =
    tableTab === "global" ? GLOBAL_PLATFORMS : INDIAN_PLATFORMS;
  const activeRows = tableTab === "global" ? GLOBAL_ROWS : INDIAN_ROWS;

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-20 sm:pt-24 md:pt-28 pb-16 sm:pb-20 space-y-12 sm:space-y-16">
      {/* 1. Cinematic Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-yellow-400/25 bg-gradient-to-br from-[#161a2c] via-[#101320] to-[#08090d] p-6 sm:p-12 shadow-2xl text-center space-y-5 sm:space-y-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-yellow-400/35 bg-yellow-400/10 px-3.5 sm:px-4 py-1.5 text-[11px] sm:text-xs font-extrabold uppercase tracking-[0.12em] text-yellow-300">
          <EyeOff className="h-3.5 w-3.5 shrink-0" />
          100% Ad-Free · Zero Trackers · Zero Paywalls
        </div>

        <h1 className="mx-auto max-w-3xl text-3xl sm:text-5xl font-black tracking-tight text-white leading-[1.1]">
          Built for Cinema.{" "}
          <span className="text-yellow-400">Not Ad Networks.</span>
        </h1>

        <p className="mx-auto max-w-2xl text-sm sm:text-lg text-zinc-300 leading-relaxed">
          Most review sites drown you in pop-ups, review-bomb wars, and vague
          percentages.{" "}
          <strong className="text-white">theCineMontage</strong> gives you one
          brutally honest answer: whether a movie or TV series deserves{" "}
          <strong className="text-emerald-300">IMAX</strong>, a{" "}
          <strong className="text-yellow-300">regular theater</strong>, your{" "}
          <strong className="text-orange-300">couch</strong>, or a{" "}
          <strong className="text-rose-300">hard pass</strong>.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/explore"
            className="inline-flex items-center gap-2 rounded-full bg-yellow-400 px-6 py-3 text-sm font-black text-black hover:bg-yellow-300 transition shadow-lg shadow-yellow-400/20"
          >
            Explore Reviews
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/#tonights-pick"
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-6 py-3 text-sm font-bold text-white hover:border-yellow-400/50 hover:text-yellow-300 transition"
          >
            <Sparkles className="h-4 w-4 text-yellow-400" />
            Try Tonight&apos;s Pick
          </Link>
          <AppStoreBadge variant="default" />
        </div>

        {stats && (
          <div className="mx-auto max-w-3xl grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-white/10">
            {[
              { label: "Titles Curated", value: stats.totalTitles.toLocaleString() },
              { label: "Approved Critics", value: String(stats.criticCount) },
              {
                label: "Critic Verdicts",
                value: stats.criticVerdictCount.toLocaleString(),
              },
              { label: "Ads & Paywalls", value: "$0" },
            ].map((s) => (
              <div
                key={s.label}
                className="rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2.5"
              >
                <p className="text-xl sm:text-2xl font-black text-white tabular-nums">
                  {s.value}
                </p>
                <p className="text-[11px] font-semibold text-zinc-400">
                  {s.label}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. Interactive 2-Tab Comparison Table */}
      <section className="space-y-5 sm:space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.14em] text-yellow-400">
              <Award className="h-3.5 w-3.5" />
              Side-by-Side Comparison
            </span>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              How theCineMontage Stacks Up
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-xl">
              An honest, feature-by-feature look at how we compare against
              global review giants and leading Indian cinema platforms.
            </p>
          </div>

          {/* 2-Tab Switcher — full width on phones for easy thumb tapping */}
          <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto rounded-2xl border border-white/15 bg-[#10131d] p-1.5 gap-1">
            <button
              type="button"
              onClick={() => setTableTab("global")}
              className={`rounded-xl px-3 sm:px-4 py-2 text-xs font-extrabold transition cursor-pointer whitespace-nowrap ${
                tableTab === "global"
                  ? "bg-yellow-400 text-black shadow-md"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              Global Platforms (5)
            </button>
            <button
              type="button"
              onClick={() => setTableTab("indian")}
              className={`rounded-xl px-3 sm:px-4 py-2 text-xs font-extrabold transition cursor-pointer whitespace-nowrap ${
                tableTab === "indian"
                  ? "bg-yellow-400 text-black shadow-md"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              Indian Platforms (4)
            </button>
          </div>
        </div>

        <div className="flex items-center justify-end md:hidden">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-semibold text-zinc-400">
            Swipe table to compare platforms →
          </span>
        </div>

        <div className="overflow-x-auto rounded-3xl border border-white/12 bg-[#0d1019] shadow-2xl">
          <table className="w-full min-w-[740px] border-collapse text-left">
            <thead>
              <tr className="border-b border-white/10 bg-[#121624]">
                <th className="sticky left-0 z-10 bg-[#121624] py-4 sm:py-5 px-4 sm:px-5 text-xs font-extrabold uppercase tracking-wider text-zinc-400 w-[185px] sm:w-[30%] border-r border-white/10 md:border-r-0">
                  Feature
                </th>
                <th className="py-4 sm:py-5 px-3 sm:px-4 text-center bg-yellow-400/[0.09] border-x border-yellow-400/25">
                  <div className="flex flex-col items-center gap-1">
                    <span className="text-xs sm:text-sm font-black text-white whitespace-nowrap">
                      the<span className="text-yellow-400">Cine</span>Montage
                    </span>
                    <span className="rounded-full bg-yellow-400 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-black whitespace-nowrap">
                      Free &amp; Ad-Free
                    </span>
                  </div>
                </th>
                {activePlatforms.map((name) => (
                  <th
                    key={name}
                    className="py-4 sm:py-5 px-3 text-center text-xs font-extrabold text-zinc-300"
                  >
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8">
              {activeRows.map((row) => (
                <tr
                  key={row.feature}
                  className="hover:bg-white/[0.02] transition"
                >
                  <td className="sticky left-0 z-10 bg-[#0d1019] py-3.5 sm:py-4 px-4 sm:px-5 border-r border-white/10 md:border-r-0">
                    <p className="text-xs sm:text-sm font-extrabold text-white leading-snug">
                      {row.feature}
                    </p>
                    <p className="hidden sm:block text-[11px] text-zinc-400 mt-0.5 leading-snug">
                      {row.subtitle}
                    </p>
                  </td>
                  <td className="py-3.5 sm:py-4 px-3 sm:px-4 bg-yellow-400/[0.05] border-x border-yellow-400/20">
                    <RenderCell cell={row.cinemontage} highlight />
                  </td>
                  {row.others.map((cell, i) => (
                    <td key={i} className="py-3.5 sm:py-4 px-3">
                      <RenderCell cell={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. The Signature 5-Tier Color Scale */}
      <section className="space-y-6">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.14em] text-yellow-400">
            <Sparkles className="h-3.5 w-3.5" />
            Our Signature System
          </span>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            The 5-Tier Color Verdict Scale (0 to 5)
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl">
            Stop guessing what &ldquo;78%&rdquo; or &ldquo;6.4/10&rdquo; means.
            Every stepped score maps immediately to a color and a real-world
            watch call for both Movies and TV Series.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {COLOR_TIERS.map((tier) => (
            <div
              key={tier.range}
              className={`rounded-2xl border p-4 space-y-3 ${tier.ring}`}
            >
              <span
                className={`inline-flex rounded-xl border px-3 py-1 text-sm font-black tabular-nums ${tier.badge}`}
              >
                {tier.range}
              </span>
              <p className={`text-xs font-extrabold uppercase tracking-wider ${tier.accent}`}>
                {tier.tag}
              </p>
              <div className="space-y-1.5 text-xs text-zinc-300 leading-snug">
                <p>
                  <strong className="text-white">Movie:</strong> {tier.movieMsg}
                </p>
                <p>
                  <strong className="text-white">Series:</strong>{" "}
                  {tier.seriesMsg}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Feature Bento Grid (Links straight to live features) */}
      <section className="space-y-6">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.14em] text-yellow-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            Built for Modern Movie Lovers
          </span>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            Everything You Need — Zero Clutter
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            {
              icon: Sparkles,
              color: "text-yellow-400",
              title: "10-Second Tonight's Pick",
              desc: "Filter by Netflix, Prime, Apple TV+, In Theaters, language, genre, and minimum verdict — then tap Shuffle for instant picks.",
              href: "/#tonights-pick",
              cta: "Try Tonight's Pick →",
            },
            {
              icon: ImageIcon,
              color: "text-emerald-400",
              title: "1-Tap HD Verdict Cards",
              desc: "Generate dark-cinema 9:16 Instagram Story & 1:1 X cards featuring the poster, your exact score, and verdict tagline in one tap.",
              href: "/explore",
              cta: "Open Any Title →",
            },
            {
              icon: Users,
              color: "text-indigo-400",
              title: "The Room, Taste Match & Block",
              desc: "Follow reviewers whose taste matches yours (live Taste Match %), surface friends first, and remove or block unwanted users anytime.",
              href: "/explore",
              cta: "Explore The Room →",
            },
            {
              icon: Calendar,
              color: "text-amber-400",
              title: "Watch Diary & Yearly Wrapped",
              desc: "Log every watch by venue (IMAX, Theater, or Couch) and download your shareable yearly CineMontage Wrapped card for free.",
              href: "/wrapped",
              cta: "Open My Wrapped →",
            },
            {
              icon: BellRing,
              color: "text-rose-400",
              title: "Zero-Spoiler Notify Me Alerts",
              desc: "Tap Notify Me on any Coming Soon release and get a native lock-screen alert on iOS & Android the moment the verdict goes live.",
              href: "/explore?status=upcoming",
              cta: "Browse Coming Soon →",
            },
            {
              icon: Smartphone,
              color: "text-sky-400",
              title: "Web & Native iOS Live Today",
              desc: "Blazing-fast web experience and native iPhone/iPad app on the App Store today — with Android (Closed Testing) and Apple Vision Pro coming soon.",
              href: "/founder",
              cta: "Meet the Founders →",
            },
          ].map((card) => (
            <Link
              key={card.title}
              href={card.href}
              className="group flex flex-col justify-between rounded-2xl border border-white/10 bg-gradient-to-br from-[#121623] to-[#0b0e17] p-6 space-y-4 hover:border-yellow-400/40 transition shadow-lg"
            >
              <div className="space-y-3">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/5">
                  <card.icon className={`h-5 w-5 ${card.color}`} />
                </div>
                <h3 className="text-lg font-black text-white group-hover:text-yellow-300 transition">
                  {card.title}
                </h3>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  {card.desc}
                </p>
              </div>
              <span className="text-xs font-extrabold text-yellow-300">
                {card.cta}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* 5. Global Cinema Promise + Bottom CTA */}
      <section className="rounded-3xl border border-white/12 bg-gradient-to-r from-[#141827] via-[#101320] to-[#141827] p-8 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-yellow-400">
            <Globe className="h-3.5 w-3.5" />
            Hollywood · Bollywood · South Indian · Korean · Japanese
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-white">
            Ready to Ditch Pop-Ups Forever?
          </h2>
          <p className="text-sm text-zinc-400">
            Join <strong className="text-white">The Room</strong> in 1 tap with
            Google, Apple, or Email — completely free, forever ad-free.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {!user ? (
            <button
              type="button"
              onClick={() => openAuthModal("register")}
              className="rounded-full bg-yellow-400 px-6 py-3 text-sm font-black text-black hover:bg-yellow-300 transition cursor-pointer shadow-lg shadow-yellow-400/20"
            >
              Join The Room Free
            </button>
          ) : (
            <Link
              href="/wrapped"
              className="rounded-full bg-yellow-400 px-6 py-3 text-sm font-black text-black hover:bg-yellow-300 transition shadow-lg shadow-yellow-400/20"
            >
              Open My Wrapped
            </Link>
          )}
          <Link
            href="/methodology"
            className="rounded-full border border-white/15 bg-white/5 px-5 py-3 text-sm font-bold text-white hover:border-yellow-400/40 hover:text-yellow-300 transition"
          >
            Methodology &amp; Charter
          </Link>
          <Link
            href="/founder"
            className="rounded-full border border-white/15 bg-white/5 px-5 py-3 text-sm font-bold text-white hover:border-yellow-400/40 hover:text-yellow-300 transition"
          >
            Meet The Sarvan Brothers
          </Link>
        </div>
      </section>

      {/* 6. Trademark & Factual Comparison Disclaimer */}
      <section className="rounded-2xl border border-white/10 bg-[#0b0e17] px-5 py-4 text-[11.5px] leading-relaxed text-zinc-500">
        <p>
          <strong className="text-zinc-400">Disclaimer &amp; Trademarks:</strong>{" "}
          All third-party names, brands, and trademarks mentioned on this page
          (including IMDb, Rotten Tomatoes, IGN, Letterboxd, Trakt, Moctale,
          Times of India, Indian Express, and Bollywood Hungama) are the
          property of their respective owners and are referenced strictly for
          factual feature comparison. theCineMontage is an independent platform
          and is not affiliated with, sponsored by, or endorsed by any of the
          platforms listed above. Feature availability reflects publicly
          available free tiers as of December 2026 and is subject to change.
          Catalog metadata, posters, and streaming availability are sourced via
          TMDB, JustWatch, OMDb, and MDBList; this product uses the TMDB API
          but is not endorsed or certified by TMDB.
        </p>
      </section>
    </div>
  );
}
