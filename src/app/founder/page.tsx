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
  const [
    totalTitles,
    movieCount,
    seriesCount,
    criticVerdictCount,
    roomVerdictCount,
    approvedCriticCount,
  ] = await Promise.all([
    prisma.title.count(),
    prisma.title.count({ where: { type: "MOVIE" } }),
    prisma.title.count({ where: { type: "TV_SERIES" } }),
    prisma.roomReview.count({ where: { user: { isCritic: true } } }),
    prisma.roomReview.count({ where: { user: { isCritic: false } } }),
    prisma.user.count({ where: { isCritic: true } }),
  ]);

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 pt-28 md:pt-32 pb-20 space-y-12">
      {/* Editorial Hero with Large Sarvan Brothers Portrait */}
      <header className="relative overflow-hidden rounded-3xl border border-yellow-400/20 bg-gradient-to-br from-[#141724] via-[#0e111b] to-[#08090d] p-7 sm:p-10 lg:p-12 shadow-2xl">
        <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-yellow-400/12 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-amber-500/10 blur-3xl" />

        <div className="relative grid grid-cols-1 md:grid-cols-12 items-center gap-8 lg:gap-10">
          {/* Left: Editorial Copy */}
          <div className="md:col-span-7 space-y-5 order-2 md:order-1">
            <span className="inline-flex items-center gap-2 rounded-full border border-yellow-400/35 bg-yellow-400/10 px-3.5 py-1 text-[11px] font-bold uppercase tracking-widest text-yellow-300">
              <Clapperboard className="h-3.5 w-3.5" />
              Behind theCineMontage
            </span>

            <div>
              <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-[1.06]">
                The Sarvan Brothers
              </h1>
              <p className="mt-2 text-sm sm:text-base font-semibold text-yellow-300/95">
                Parth &amp; Raj Sarvan — Founders &amp; Creators of theCineMontage
              </p>
            </div>

            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
              <strong className="text-white">theCineMontage</strong> was born from
              a simple frustration: deciding what to watch shouldn&apos;t mean
              dodging pop-ups, auto-playing video ads, or bouncing between
              multiple review apps. We built it to feel like cinema itself — dark,
              calm, fast, and brutally honest about{" "}
              <em className="text-yellow-200 not-italic font-semibold">where</em>{" "}
              a movie or series deserves to be watched.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs font-semibold text-zinc-300">
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                100% Ad-Free &amp; Independent
              </span>
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                Web &amp; Native iOS Live · Android &amp; Vision Pro Coming Soon
              </span>
            </div>
          </div>

          {/* Right: Large Cinema-Framed Founders Photo */}
          <div className="md:col-span-5 order-1 md:order-2">
            <figure className="group relative mx-auto max-w-sm md:max-w-none overflow-hidden rounded-2xl border border-yellow-400/30 bg-black shadow-2xl shadow-black/60">
              <img
                src="/images/founders-sarvan-brothers.jpg"
                alt="Parth and Raj Sarvan — The Sarvan Brothers, Founders of theCineMontage"
                className="w-full aspect-[3/4] object-cover object-center transition duration-500 group-hover:scale-[1.02]"
              />
              <div
                data-keep-dark="true"
                data-overlay="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent px-4 pt-12 pb-3.5"
              >
                <p className="text-xs font-extrabold tracking-wide text-white">
                  Parth &amp; Raj Sarvan
                </p>
                <p className="text-[11px] font-medium text-yellow-300/90">
                  The Sarvan Brothers · Founders
                </p>
              </div>
            </figure>
          </div>
        </div>
      </header>

      {/* Live Platform Snapshot */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {[
          {
            label: "Titles Curated",
            value: totalTitles.toLocaleString(),
            icon: Sparkles,
            accent: "text-yellow-400",
          },
          {
            label: "Movies",
            value: movieCount.toLocaleString(),
            icon: Film,
            accent: "text-sky-400",
          },
          {
            label: "TV Series",
            value: seriesCount.toLocaleString(),
            icon: Tv,
            accent: "text-indigo-400",
          },
          {
            label: "Critic Verdicts",
            value: criticVerdictCount.toLocaleString(),
            icon: Star,
            accent: "text-purple-400",
          },
          {
            label: "Room Verdicts",
            value: roomVerdictCount.toLocaleString(),
            icon: Users,
            accent: "text-cyan-400",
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
            className="rounded-2xl border border-white/10 bg-[#10131d] p-4 sm:p-5 space-y-2"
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
                ? ` (${approvedCriticCount} approved · ${criticVerdictCount.toLocaleString()} verdicts)`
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
              {roomVerdictCount > 0
                ? ` (${roomVerdictCount.toLocaleString()} member verdicts and growing)`
                : ""}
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
