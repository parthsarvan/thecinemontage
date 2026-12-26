"use client";

import React from "react";
import { BadgeCheck, Star } from "lucide-react";

interface VerifiedBadgeProps {
  /** "icon" = compact checkmark next to username; "pill" = full "Verified Member" pill */
  variant?: "icon" | "pill";
  size?: "sm" | "md";
  className?: string;
}

/**
 * Distinguishes Verified Members (confirmed real email via 6-digit code or Google/Apple Sign-In)
 * from Standard Members across The Room reviews, Member Profiles, Followers, and Account Settings.
 */
export function VerifiedBadge({
  variant = "icon",
  size = "sm",
  className = "",
}: VerifiedBadgeProps) {
  if (variant === "pill") {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full border border-sky-400/40 bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-300 ${className}`}
        title="Verified Member — Real email confirmed"
      >
        <BadgeCheck className="h-3 w-3 shrink-0" />
        Verified Member
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 text-sky-400 ${className}`}
      title="Verified Member"
      aria-label="Verified Member"
    >
      <BadgeCheck className={size === "md" ? "h-5 w-5" : "h-3.5 w-3.5"} />
    </span>
  );
}

interface CriticBadgeProps {
  variant?: "icon" | "pill";
  size?: "sm" | "md";
  publication?: string | null;
  className?: string;
}

/**
 * Distinguishes Founder-approved Critics (merit-based, free) whose reviews
 * power the dedicated Critics Score pillar alongside The Founder's Cut and The Room.
 */
export function CriticBadge({
  variant = "icon",
  size = "sm",
  publication,
  className = "",
}: CriticBadgeProps) {
  const titleText = publication
    ? `Approved Critic — ${publication}`
    : "theCineMontage Approved Critic";

  if (variant === "pill") {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full border border-purple-400/45 bg-purple-500/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-purple-200 ${className}`}
        title={titleText}
      >
        <Star className="h-3 w-3 shrink-0 fill-purple-300 text-purple-300" />
        Approved Critic
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 text-purple-300 ${className}`}
      title={titleText}
      aria-label={titleText}
    >
      <Star
        className={
          size === "md"
            ? "h-5 w-5 fill-purple-400 text-purple-300"
            : "h-3.5 w-3.5 fill-purple-400 text-purple-300"
        }
      />
    </span>
  );
}
