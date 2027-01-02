import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicationHubBySlug } from "@/lib/publications";
import { PublicationHubClient } from "@/components/PublicationHubClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const hub = await getPublicationHubBySlug(slug);
  if (!hub) {
    return { title: "Publication Not Found — theCineMontage" };
  }
  const description =
    hub.bio?.trim() ||
    `Explore ${hub.reviewCount} movie & TV verdicts from ${hub.contributorCount} Approved Critic${hub.contributorCount === 1 ? "" : "s"} at ${hub.name} on theCineMontage.`;

  return {
    title: `${hub.name} — Publication Hub | theCineMontage`,
    description,
    alternates: { canonical: `/publication/${hub.slug}` },
  };
}

export default async function PublicationHubPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const hub = await getPublicationHubBySlug(slug);
  if (!hub) {
    notFound();
  }
  return <PublicationHubClient publication={hub} />;
}
