import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  Star,
  ArrowRight,
  Award,
  ShieldCheck,
  BookOpen,
  Scale,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { extractSafeUrls } from "@/lib/critics";
import { snapToSteppedScale } from "@/lib/scoring";
import {
  CriticsDirectoryClient,
  type PublicCriticItem,
} from "@/components/CriticsDirectoryClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Approved Critics — Founding Panel | theCineMontage",
  description:
    "Meet the accredited independent film & TV critics powering theCineMontage's dedicated Critics Score — 100% ad-free and isolated from review-bombing.",
  alternates: { canonical: "/critics" },
};

function formatHostLabel(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./i, "");
    if (host.includes("youtube.com") || host.includes("youtu.be")) return "YouTube";
    if (host.includes("rottentomatoes.com")) return "Rotten Tomatoes";
    if (host.includes("letterboxd.com")) return "Letterboxd";
    if (host.includes("substack.com")) return "Substack";
    if (host.includes("linktr.ee")) return "Linktree";
    if (host.includes("imdb.com")) return "IMDb";
    if (host.includes("x.com") || host.includes("twitter.com")) return "X";
    return host;
  } catch {
    return "Website";
  }
}

export default async function CriticsDirectoryPage() {
  const criticsRaw = await prisma.user.findMany({
    where: { isCritic: true },
    select: {
      id: true,
      name: true,
      avatarUrl: true,
      criticPublication: true,
      criticApprovedAt: true,
      createdAt: true,
      reviews: {
        select: { score: true },
      },
      criticApplications: {
        where: { status: "APPROVED" },
        orderBy: { reviewedAt: "desc" },
        take: 1,
        select: {
          publicationName: true,
          existingPlatforms: true,
          portfolioLinks: true,
        },
      },
    },
  });

  // Strict join-order sequence: oldest approved critic = #1, next = #2, etc.
  const orderedRaw = [...criticsRaw].sort(
    (a, b) =>
      (a.criticApprovedAt ?? a.createdAt).getTime() -
      (b.criticApprovedAt ?? b.createdAt).getTime()
  );

  const critics: PublicCriticItem[] = orderedRaw.map((c, idx) => {
    const app = c.criticApplications[0] ?? null;
    const reviewCount = c.reviews.length;
    const avgScore =
      reviewCount > 0
        ? snapToSteppedScale(
            c.reviews.reduce((sum, r) => sum + r.score, 0) / reviewCount
          )
        : null;
    const platforms = (app?.existingPlatforms ?? "")
      .split(/[,•|/\n]+/)
      .map((p) => p.trim())
      .filter((p) => p.length > 0 && p.length <= 42)
      .slice(0, 4);

    return {
      id: c.id,
      joinOrder: idx + 1,
      name: c.name,
      avatarUrl: c.avatarUrl ?? null,
      publication:
        c.criticPublication?.trim() ||
        app?.publicationName?.trim() ||
        "Independent Critic",
      platforms,
      portfolioUrls: extractSafeUrls(app?.portfolioLinks).map((url) => ({
        url,
        label: formatHostLabel(url),
      })),
      reviewCount,
      avgScore,
      approvedDate: (c.criticApprovedAt ?? c.createdAt).toLocaleDateString(
        "en-US",
        { month: "short", year: "numeric" }
      ),
    };
  });

  const totalCriticReviews = critics.reduce((sum, c) => sum + c.reviewCount, 0);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-28 md:pt-32 pb-20 space-y-10">
      {/* Editorial Hero Header */}
      <header className="relative overflow-hidden rounded-3xl border border-purple-400/25 bg-gradient-to-br from-[#171329] via-[#101322] to-[#08090d] p-7 sm:p-10 shadow-2xl">
        <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-purple-500/15 blur-3xl" />

        <div className="relative space-y-5">
          <span className="inline-flex items-center gap-2 rounded-full border border-purple-400/35 bg-purple-500/15 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-widest text-purple-200">
            <Star className="h-3.5 w-3.5 fill-purple-400 text-purple-300" />
            Approved Critics Panel
          </span>

          <div className="space-y-3">
            <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white">
              Founding Approved Critics
            </h1>
            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed max-w-2xl">
              Meet the accredited independent film &amp; TV critics powering{" "}
              <strong className="text-white">theCineMontage</strong>&apos;s
              dedicated Critics Score — listed in Founding join order, isolated
              from audience review-bombing, 100% ad-free, and unlocked early for
              press screenings.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs font-bold text-zinc-200">
              <Award className="h-3.5 w-3.5 text-purple-300" />
              <span className="tabular-nums">{critics.length}</span>{" "}
              {critics.length === 1 ? "Founding Critic" : "Approved Critics"}
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs font-bold text-zinc-200">
              <BookOpen className="h-3.5 w-3.5 text-yellow-400" />
              <span className="tabular-nums">{totalCriticReviews}</span>{" "}
              {totalCriticReviews === 1 ? "Critic Verdict" : "Critic Verdicts"}
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-bold text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Vetted Humans · Zero Ads
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/for-critics"
              className="inline-flex items-center gap-2 rounded-full bg-purple-500 px-5 py-2.5 text-xs sm:text-sm font-black text-white hover:bg-purple-400 transition shadow-lg shadow-purple-500/20"
            >
              <Star className="h-4 w-4 fill-white" />
              Claim Your Critic Page (60s)
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/methodology"
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2.5 text-xs sm:text-sm font-bold text-zinc-200 hover:border-yellow-400/45 hover:text-white transition"
            >
              <ShieldCheck className="h-4 w-4 text-emerald-300" />
              Methodology &amp; Charter
            </Link>
            <Link
              href="/critics/code-of-conduct"
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2.5 text-xs sm:text-sm font-bold text-zinc-200 hover:border-purple-400/45 hover:text-white transition"
            >
              <Scale className="h-4 w-4 text-purple-300" />
              Code of Conduct
            </Link>
          </div>
        </div>
      </header>

      {/* Compact Scalable Roster with Search, Sort & Pagination */}
      <CriticsDirectoryClient critics={critics} />

      {/* Recruiting Footer Banner */}
      <section className="rounded-3xl border border-white/10 bg-[#10131d] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="space-y-1.5 max-w-xl">
          <p className="text-[11px] font-extrabold uppercase tracking-widest text-purple-300">
            Free · Merit-Based · Zero Ads
          </p>
          <h2 className="text-lg sm:text-xl font-black text-white">
            Publish film or TV reviews? Join our Founding Critics panel.
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
            Get your dedicated <strong className="text-purple-200">★ Critic</strong>{" "}
            badge, publication credit on every review, early press-screening
            review access, per-season TV ratings, and 1-click HD Verdict Cards
            for X &amp; Instagram Stories.
          </p>
        </div>

        <Link
          href="/account#critic-apply"
          className="inline-flex items-center justify-center gap-2 rounded-full bg-yellow-400 px-5 py-3 text-xs sm:text-sm font-black text-black hover:bg-yellow-300 transition shrink-0"
        >
          Apply Now
          <ArrowRight className="h-4 w-4" />
        </Link>
      </section>
    </div>
  );
}
