import React from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import {
  loadPublicMemberMetadata,
  loadPublicMemberProfilePaginated,
} from "@/lib/memberProfile";
import { MemberProfileClient } from "@/components/MemberProfileClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const member = await loadPublicMemberMetadata(id);
  if (!member) {
    return { title: "Member Not Found — theCineMontage" };
  }
  return {
    title: member.isCritic
      ? `${member.name} — Approved Critic | theCineMontage`
      : `${member.name} — Reviews in The Room | theCineMontage`,
    description: member.isCritic
      ? `Browse ${member.reviewCount} movie and TV series verdicts by Approved Critic ${member.name}${member.criticPublication ? ` (${member.criticPublication})` : ""} on theCineMontage.`
      : `Read ${member.reviewCount} movie and TV series verdicts by ${member.name} in The Room on theCineMontage.`,
  };
}

export default async function MemberProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const member = await loadPublicMemberProfilePaginated(id, 24);
  if (!member) {
    notFound();
  }
  return (
    <MemberProfileClient
      member={member}
      serverPaginated
      initialTotal={member.initialTotal}
      initialTotalPages={member.initialTotalPages}
    />
  );
}
