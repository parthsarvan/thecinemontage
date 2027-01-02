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
import {
  formatCriticLinkLabel,
  getPublicationSlugForName,
  resolvePublicCriticLinks,
} from "@/lib/critics";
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

export default async function CriticsDirectoryPage() {
  const [criticsRaw, configuredPublications] = await Promise.all([
    prisma.user.findMany({
      where: { isCritic: true },
      select: {
        id: true,
        name: true,
        avatarUrl: true,
        criticPublication: true,
        publicationId: true,
        publication: {
          select: {
            id: true,
            slug: true,
            name: true,
            logoUrl: true,
            websiteUrl: true,
            createdAt: true,
          },
        },
        criticApprovedAt: true,
        criticProfileLinks: true,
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
    }),
    prisma.publication.findMany({
      select: {
        id: true,
        slug: true,
        name: true,
        logoUrl: true,
        websiteUrl: true,
        createdAt: true,
      },
    }),
  ]);

  // Build ONE unified Accredited Roster combining individual Approved Critics
  // and configured Publication Hubs (grouping linked contributors cleanly under their Publication block!)
  // sorted strictly by Founding join order (#1, #2, #3...).
  type RosterDraft = {
    sortDate: Date;
    item: Omit<PublicCriticItem, "joinOrder">;
  };

  const drafts: RosterDraft[] = [];
  const pubContributorsMap = new Map<string, typeof criticsRaw>();

  for (const c of criticsRaw) {
    if (c.publicationId && c.publication) {
      const list = pubContributorsMap.get(c.publicationId) ?? [];
      list.push(c);
      pubContributorsMap.set(c.publicationId, list);
    }
  }

  // Only collapse into a grouped "N Contributors" Publication card when 2+ critics are linked!
  // If a publication has only 1 linked critic, display them normally as an individual critic card
  // (their yellow publication link still opens /publication/[slug]!).
  const groupedPubIds = new Set<string>();
  for (const [pubId, members] of pubContributorsMap.entries()) {
    if (members.length >= 2) {
      groupedPubIds.add(pubId);
    }
  }

  for (const c of criticsRaw) {
    if (c.publicationId && groupedPubIds.has(c.publicationId)) {
      continue;
    }

    const app = c.criticApplications[0] ?? null;
    const reviewCount = c.reviews.length;
    const avgScore =
      reviewCount > 0
        ? snapToSteppedScale(
            c.reviews.reduce((sum, r) => sum + r.score, 0) / reviewCount
          )
        : null;
    const resolvedPubName =
      c.publication?.name?.trim() ||
      c.criticPublication?.trim() ||
      app?.publicationName?.trim() ||
      "Independent Critic";
    const joinDate = c.criticApprovedAt ?? c.createdAt;

    drafts.push({
      sortDate: joinDate,
      item: {
        id: c.id,
        href: `/member/${c.id}`,
        name: c.name,
        avatarUrl: c.avatarUrl ?? null,
        publication: resolvedPubName,
        publicationSlug:
          c.publication?.slug ?? getPublicationSlugForName(resolvedPubName),
        contributorNames: [],
        platforms: [],
        portfolioUrls: resolvePublicCriticLinks(
          c.criticProfileLinks,
          app?.portfolioLinks,
          4
        ),
        reviewCount,
        avgScore,
        approvedDate: joinDate.toLocaleDateString("en-US", {
          month: "short",
          year: "numeric",
        }),
      },
    });
  }

  for (const pub of configuredPublications) {
    if (!groupedPubIds.has(pub.id)) continue;
    const members = pubContributorsMap.get(pub.id) ?? [];
    if (members.length < 2) continue;

    const sortedMembers = [...members].sort(
      (a, b) =>
        (a.criticApprovedAt ?? a.createdAt).getTime() -
        (b.criticApprovedAt ?? b.createdAt).getTime()
    );
    const earliestJoin =
      sortedMembers[0].criticApprovedAt ?? sortedMembers[0].createdAt ?? pub.createdAt;

    const allScores = sortedMembers.flatMap((m) => m.reviews.map((r) => r.score));
    const reviewCount = allScores.length;
    const avgScore =
      reviewCount > 0
        ? snapToSteppedScale(
            allScores.reduce((sum, s) => sum + s, 0) / reviewCount
          )
        : null;

    // Deduplicate link pills by display label so e.g. asianmoviepulse.com only appears once
    const linksByLabel = new Map<string, { url: string; label: string }>();
    if (pub.websiteUrl) {
      const label = formatCriticLinkLabel(pub.websiteUrl);
      linksByLabel.set(label.toLowerCase(), {
        url: pub.websiteUrl,
        label,
      });
    }
    for (const m of sortedMembers) {
      const resolved = resolvePublicCriticLinks(
        m.criticProfileLinks,
        m.criticApplications[0]?.portfolioLinks,
        4
      );
      for (const l of resolved) {
        const key = l.label.toLowerCase();
        if (linksByLabel.size < 4 && !linksByLabel.has(key)) {
          linksByLabel.set(key, l);
        }
      }
    }

    drafts.push({
      sortDate: earliestJoin,
      item: {
        id: `pub-${pub.id}`,
        href: `/publication/${pub.slug}`,
        name: pub.name,
        avatarUrl: pub.logoUrl ?? null,
        publication: `${sortedMembers.length} Contributors`,
        publicationSlug: null,
        contributorNames: sortedMembers.map((m) => m.name),
        platforms: [],
        portfolioUrls: Array.from(linksByLabel.values()),
        reviewCount,
        avgScore,
        approvedDate: earliestJoin.toLocaleDateString("en-US", {
          month: "short",
          year: "numeric",
        }),
      },
    });
  }

  drafts.sort((a, b) => a.sortDate.getTime() - b.sortDate.getTime());

  const critics: PublicCriticItem[] = drafts.map((d, idx) => ({
    ...d.item,
    joinOrder: idx + 1,
  }));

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
            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed max-w-2xl">
              We spotlight each critic&apos;s own independent publication,
              website, YouTube channel, podcast, and social profiles — sending
              readers straight to their home rather than third-party
              aggregators.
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

      {/* Unified Accredited Roster (Critics & Publications in one numbered grid) */}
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
