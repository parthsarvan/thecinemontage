import React from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getVerdict, type MediaType } from "@/lib/scoring";
import {
  MemberProfileClient,
  type MemberPublicProfileDTO,
} from "@/components/MemberProfileClient";

export const dynamic = "force-dynamic";

async function loadPublicMember(
  id: string
): Promise<MemberPublicProfileDTO | null> {
  if (!id || id.length > 64) return null;

  const member = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      createdAt: true,
      reviews: {
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          score: true,
          comment: true,
          createdAt: true,
          updatedAt: true,
          title: {
            select: {
              id: true,
              slug: true,
              title: true,
              type: true,
              releaseYear: true,
              posterUrl: true,
              language: true,
              foundersCutScore: true,
              isUpcoming: true,
            },
          },
        },
      },
    },
  });

  if (!member) return null;

  const publicReviews = member.reviews
    .filter((r) => !r.title.isUpcoming)
    .map((r) => {
      const mediaType = r.title.type as MediaType;
      return {
        id: r.id,
        score: r.score,
        verdict: getVerdict(r.score, mediaType),
        comment: r.comment,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
        title: {
          id: r.title.id,
          slug: r.title.slug,
          title: r.title.title,
          type: mediaType,
          releaseYear: r.title.releaseYear,
          posterUrl: r.title.posterUrl,
          language: r.title.language,
          foundersCutScore: r.title.foundersCutScore,
          foundersCutVerdict: getVerdict(r.title.foundersCutScore, mediaType),
        },
      };
    });

  const reviewCount = publicReviews.length;
  const movieCount = publicReviews.filter((r) => r.title.type === "MOVIE").length;
  const seriesCount = publicReviews.filter(
    (r) => r.title.type === "TV_SERIES"
  ).length;
  const averageScore =
    reviewCount > 0
      ? Number(
          (
            publicReviews.reduce((acc, r) => acc + r.score, 0) / reviewCount
          ).toFixed(1)
        )
      : null;

  return {
    id: member.id,
    name: member.name,
    memberSince: member.createdAt.toISOString(),
    reviewCount,
    movieCount,
    seriesCount,
    averageScore,
    reviews: publicReviews,
  };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const member = await loadPublicMember(id);
  if (!member) {
    return { title: "Member Not Found — theCineMontage" };
  }
  return {
    title: `${member.name} — Reviews in The Room | theCineMontage`,
    description: `Read ${member.reviewCount} movie and TV series verdicts by ${member.name} in The Room on theCineMontage.`,
  };
}

export default async function MemberProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const member = await loadPublicMember(id);
  if (!member) {
    notFound();
  }
  return <MemberProfileClient member={member} />;
}
