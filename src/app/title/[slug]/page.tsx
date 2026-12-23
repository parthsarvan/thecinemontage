import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { toPublicTitle, toRoomReviewDTO } from "@/lib/serializers";
import { findSimilarTitles } from "@/lib/feed";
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
  // Intentionally omit the score so sharing creates curiosity and drives clicks
  const pageTitle = title.isUpcoming
    ? `${title.title} (${title.releaseYear}) — Coming Soon | theCineMontage`
    : `${title.title} (${title.releaseYear}) — Should You Watch It? | theCineMontage`;
  const description = title.isUpcoming
    ? `Get notified on theCineMontage the moment The Founder's Cut verdict drops for ${title.title} (${label}).`
    : `Check out The Founder's Cut & The Room review for ${title.title} (${label}) on theCineMontage — 100% ad-free cinema verdicts.`;
  const shareImage = title.backdropUrl || title.posterUrl;

  return {
    title: pageTitle,
    description,
    openGraph: {
      title: pageTitle,
      description,
      type: "website",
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
        include: { user: { select: { name: true } } },
      },
    },
  });

  if (!title) {
    notFound();
  }

  const publicTitle = toPublicTitle(title);
  const [otherTitles, user] = await Promise.all([
    prisma.title.findMany({ where: { id: { not: title.id } } }),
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
    otherTitles.map(toPublicTitle),
    10
  );

  return (
    <TitleDetailClient
      initialTitle={publicTitle}
      initialReviews={title.reviews.map(toRoomReviewDTO)}
      similarTitles={similarTitles}
      initialInWatchlist={initialInWatchlist}
      initialIsNotifying={initialIsNotifying}
    />
  );
}
