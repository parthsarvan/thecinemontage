import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  PUBLIC_CARD_SELECT,
  toPublicCardTitle,
  toPublicTitle,
  toRoomReviewDTO,
} from "@/lib/serializers";
import { findSimilarTitles } from "@/lib/feed";
import { getServerTicketRegion } from "@/lib/serverRegion";
import { TitleDetailClient } from "@/components/TitleDetailClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const title = await prisma.title.findUnique({
    where: { slug },
    select: {
      title: true,
      type: true,
      releaseYear: true,
      isUpcoming: true,
      posterUrl: true,
      backdropUrl: true,
    },
  });

  if (!title) {
    return { title: "Title Not Found — theCineMontage" };
  }

  const label = title.type === "TV_SERIES" ? "TV Series" : "Movie";
  // Intentionally omit the score so sharing creates curiosity and drives clicks,
  // while including "Review" so Google searches ("<title> review") match directly.
  const pageTitle = title.isUpcoming
    ? `${title.title} (${title.releaseYear}) — Coming Soon | theCineMontage`
    : `${title.title} (${title.releaseYear}) Review — Should You Watch It? | theCineMontage`;
  const description = title.isUpcoming
    ? `Get notified on theCineMontage the moment The Founder's Cut verdict drops for ${title.title} (${label}).`
    : `Check out The Founder's Cut, Approved Critics & The Room review for ${title.title} (${label}) on theCineMontage — 100% ad-free cinema verdicts.`;
  const shareImage = title.backdropUrl || title.posterUrl;

  return {
    title: pageTitle,
    description,
    alternates: {
      canonical: `/title/${slug}`,
    },
    openGraph: {
      title: pageTitle,
      description,
      type: "website",
      url: `https://thecinemontage.com/title/${slug}`,
      siteName: "theCineMontage",
      images: shareImage ? [{ url: shareImage, alt: title.title }] : [],
    },
    twitter: {
      card: "summary_large_image",
      title: pageTitle,
      description,
      images: shareImage ? [shareImage] : [],
    },
  };
}

export default async function TitleDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const title = await prisma.title.findUnique({
    where: { slug },
    include: {
      reviews: {
        orderBy: { updatedAt: "desc" },
        include: {
          user: {
            select: {
              name: true,
              avatarUrl: true,
              emailVerified: true,
              isCritic: true,
              criticPublication: true,
            },
          },
        },
      },
    },
  });

  if (!title) {
    notFound();
  }

  const publicTitle = toPublicTitle(title);
  const [otherTitles, user] = await Promise.all([
    prisma.title.findMany({
      where: { id: { not: title.id }, isUpcoming: false },
      select: PUBLIC_CARD_SELECT,
    }),
    getCurrentUser(),
  ]);

  let initialInWatchlist = false;
  let initialIsNotifying = false;
  if (user) {
    const [wl, interest] = await Promise.all([
      prisma.watchlistItem.findUnique({
        where: { userId_titleId: { userId: user.userId, titleId: title.id } },
        select: { id: true },
      }),
      prisma.upcomingInterest.findUnique({
        where: { userId_titleId: { userId: user.userId, titleId: title.id } },
        select: { id: true },
      }),
    ]);
    initialInWatchlist = Boolean(wl);
    initialIsNotifying = Boolean(interest);
  }

  const similarTitles = findSimilarTitles(
    publicTitle,
    otherTitles.map((row) => toPublicCardTitle(row)),
    10
  );

  // Google Rich Results JSON-LD (Option A: includes Founder's Cut rating on reviewed titles
  // while keeping OpenGraph social share cards 100% no-spoiler!)
  const pageUrl = `https://thecinemontage.com/title/${publicTitle.slug}`;
  const images = [publicTitle.posterUrl, publicTitle.backdropUrl].filter(
    (u): u is string => Boolean(u)
  );

  const schemaObject: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": publicTitle.type === "TV_SERIES" ? "TVSeries" : "Movie",
    name: publicTitle.title,
    url: pageUrl,
    image: images,
    description: publicTitle.intro,
    inLanguage: publicTitle.language,
    genre: publicTitle.genres,
    ...(publicTitle.releaseDate
      ? { datePublished: publicTitle.releaseDate }
      : { datePublished: `${publicTitle.releaseYear}-01-01` }),
    ...(publicTitle.castMembers.length > 0
      ? {
          actor: publicTitle.castMembers.slice(0, 8).map((name) => ({
            "@type": "Person",
            name,
          })),
        }
      : {}),
    ...(publicTitle.trailerKey
      ? {
          trailer: {
            "@type": "VideoObject",
            name: `${publicTitle.title} — Official Trailer`,
            description: publicTitle.intro,
            thumbnailUrl:
              publicTitle.backdropUrl ||
              `https://i.ytimg.com/vi/${publicTitle.trailerKey}/hqdefault.jpg`,
            uploadDate: publicTitle.releaseDate
              ? `${publicTitle.releaseDate}T00:00:00Z`
              : title.createdAt.toISOString(),
            embedUrl: `https://www.youtube-nocookie.com/embed/${publicTitle.trailerKey}`,
            contentUrl: `https://www.youtube.com/watch?v=${publicTitle.trailerKey}`,
          },
        }
      : {}),
  };

  if (!publicTitle.isUpcoming) {
    if (publicTitle.hasFoundersCut !== false) {
      schemaObject.review = {
        "@type": "Review",
        name: `${publicTitle.title} — The Founder's Cut Review`,
        url: pageUrl,
        datePublished: (title.foundersCutPublishedAt ?? title.createdAt).toISOString(),
        author: {
          "@type": "Organization",
          name: "The Sarvan Brothers",
          url: "https://thecinemontage.com/founder",
        },
        publisher: {
          "@type": "Organization",
          name: "theCineMontage",
          url: "https://thecinemontage.com",
        },
        reviewBody:
          publicTitle.foundersCutReview ||
          `The Founder's Cut verdict: ${publicTitle.foundersCutVerdict.message}.`,
        reviewRating: {
          "@type": "Rating",
          ratingValue: publicTitle.foundersCutScore,
          bestRating: 5,
          worstRating: 0,
        },
      };
    }

    if (publicTitle.roomScore !== null && publicTitle.roomReviewCount > 0) {
      schemaObject.aggregateRating = {
        "@type": "AggregateRating",
        ratingValue: publicTitle.roomScore,
        bestRating: 5,
        worstRating: 0,
        ratingCount: publicTitle.roomReviewCount,
      };
    } else if (
      publicTitle.criticScore !== null &&
      publicTitle.criticReviewCount > 0
    ) {
      schemaObject.aggregateRating = {
        "@type": "AggregateRating",
        ratingValue: publicTitle.criticScore,
        bestRating: 5,
        worstRating: 0,
        ratingCount: publicTitle.criticReviewCount,
      };
    }
  }

  const initialTicketRegion = await getServerTicketRegion();

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(schemaObject).replace(/</g, "\\u003c"),
        }}
      />
      <TitleDetailClient
        initialTitle={publicTitle}
        initialReviews={title.reviews.map(toRoomReviewDTO)}
        similarTitles={similarTitles}
        initialInWatchlist={initialInWatchlist}
        initialIsNotifying={initialIsNotifying}
        initialTicketRegion={initialTicketRegion}
      />
    </>
  );
}
