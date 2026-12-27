import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  Award,
  Clapperboard,
  Film,
  Sparkles,
  Star,
  Tv,
  Users,
  EyeOff,
  ArrowRight,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { AppStoreBadge } from "@/components/AppStoreBadge";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "The Founders — The Sarvan Brothers | theCineMontage",
  description:
    "Meet The Sarvan Brothers, founders and creators of theCineMontage — the 100% ad-free Movie & TV review platform featuring The Founder's Cut, Approved Critics, and The Room.",
  alternates: { canonical: "/founder" },
};

export default async function FounderPage() {
  const [totalTitles, movieCount, seriesCount, roomReviewCount, approvedCriticCount] =
    await Promise.all([
      prisma.title.count(),
      prisma.title.count({ where: { type: "MOVIE" } }),
      prisma.title.count({ where: { type: "TV_SERIES" } }),
      prisma.roomReview.count(),
      prisma.user.count({ where: { isCritic: true } }),
    ]);

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 pt-28 pb-20 space-y-12">
      {/* Editorial Header */}
      <header className="relative overflow-hidden rounded-3xl border border-yellow-400/20 bg-gradient-to-br from-[#141724] via-[#0e111b] to-[#08090d] p-7 sm:p-11 shadow-2xl">
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-yellow-400/10 blur-3xl" />

        <div className="relative space-y-5">
          <span className="inline-flex items-center gap-2 rounded-full border border-yellow-400/35 bg-yellow-400/10 px-3.5 py-1 text-[11px] font-bold uppercase tracking-widest text-yellow-300">
            <Clapperboard className="h-3.5 w-3.5" />
            Behind theCineMontage
          </span>

          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-yellow-400 via-amber-500 to-amber-600 text-xl font-black tracking-tight text-black shadow-lg shadow-yellow-500/20">
              SB
            </div>
            <div>
              <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white">
                The Sarvan Brothers
              </h1>
              <p className="mt-1 text-sm sm:text-base font-medium text-yellow-300/90">
                Founders &amp; Creators of theCineMontage
              </p>
            </div>
          </div>

          <p className="text-sm sm:text-base text-zinc-300 leading-relaxed max-w-2xl pt-1">
            <strong className="text-white">theCineMontage</strong> was born from
            a simple frustration: deciding what to watch shouldn&apos;t mean
            dodging pop-ups, auto-playing video ads, or bouncing between
            multiple review apps. We built it to feel like cinema itself — dark,
            calm, fast, and brutally honest about{" "}
            <em className="text-yellow-200 not-italic font-semibold">where</em>{" "}
            a movie or series deserves to be watched.
          </p>
        </div>
      </header>

      {/* Live Platform Snapshot */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        {[
          {
            label: "Titles Curated",
            value: String(totalTitles),
            icon: Sparkles,
            accent: "text-yellow-400",
          },
          {
            label: "Movies",
            value: String(movieCount),
            icon: Film,
            accent: "text-sky-400",
          },
          {
            label: "TV Series",
            value: String(seriesCount),
            icon: Tv,
            accent: "text-indigo-400",
          },
          {
            label: "Ads Served",
            value: "0",
            icon: EyeOff,
            accent: "text-emerald-400",
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-white/10 bg-[#10131d] p-5 space-y-2"
          >
            <stat.icon className={`h-4 w-4 ${stat.accent}`} />
            <p className="text-2xl sm:text-3xl font-black text-white tabular-nums">
              {stat.value}
            </p>
            <p className="text-xs font-medium text-zinc-400">{stat.label}</p>
          </div>
        ))}
      </section>

      {/* The Manifesto — 4 Pillars */}
      <section className="space-y-4">
        <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
          The Philosophy
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-white/10 bg-[#10131d] p-5 space-y-2.5">
            <Award className="h-5 w-5 text-yellow-400" />
            <h3 className="text-sm font-extrabold text-white">
              The Founder&apos;s Cut
            </h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Every score is distilled onto our signature 21-point stepped scale
              (0 to 5) and paired with a clear, actionable watch verdict—from
              IMAX &amp; Dolby must-sees to couch-night picks and hard passes.
            </p>
          </div>

          <div className="rounded-2xl border border-purple-400/20 bg-[#10131d] p-5 space-y-2.5">
            <Star className="h-5 w-5 fill-purple-400 text-purple-300" />
            <h3 className="text-sm font-extrabold text-white">
              Approved Critics
            </h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Accredited independent film &amp; TV critics
              {approvedCriticCount > 0
                ? ` (${approvedCriticCount} approved and growing)`
                : ""}{" "}
              post verdicts on their own dedicated score pillar—isolated from
              review-bombing, credited with their publication, and unlocked
              early for press screenings.{" "}
              <Link
                href="/critics"
                className="font-bold text-yellow-300 hover:text-yellow-200 underline underline-offset-2"
              >
                Meet our critics →
              </Link>{" "}
              ·{" "}
              <Link
                href="/account#critic-apply"
                className="font-bold text-purple-300 hover:text-purple-200 underline underline-offset-2"
              >
                Apply to join →
              </Link>
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#10131d] p-5 space-y-2.5">
            <Users className="h-5 w-5 text-indigo-400" />
            <h3 className="text-sm font-extrabold text-white">The Room</h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Great cinema sparks conversation. Members rate every release—and
              individual TV seasons—on the exact same stepped scale inside{" "}
              <strong className="text-zinc-200">The Room</strong>
              {roomReviewCount > 0 ? ` (${roomReviewCount} reviews and growing)` : ""}
              , standing right beside The Founder&apos;s Cut and Approved Critics.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#10131d] p-5 space-y-2.5">
            <EyeOff className="h-5 w-5 text-emerald-400" />
            <h3 className="text-sm font-extrabold text-white">
              Zero Ads. Forever Clean.
            </h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              No ad banners, no cross-site trackers, no clutter. Just real
              posters, cast, box office facts, and honest verdicts designed for
              both the web and mobile.
            </p>
          </div>
        </div>
      </section>

      {/* Clean Closing Signature + CTAs */}
      <section className="rounded-2xl border border-white/10 bg-[#10131d] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-zinc-500">
            Ready for tonight&apos;s watch?
          </p>
          <p className="mt-1 text-base sm:text-lg font-extrabold text-white">
            Explore the latest verdicts across Movies &amp; TV Series.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <AppStoreBadge variant="default" />
          <Link
            href="/movies"
            className="inline-flex items-center gap-1.5 rounded-full bg-yellow-400 px-5 py-2.5 text-xs font-bold text-black hover:bg-yellow-300 transition"
          >
            Browse Movies
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/series"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-xs font-bold text-white hover:bg-white/15 transition"
          >
            Browse TV Series
          </Link>
        </div>
      </section>
    </div>
  );
}
