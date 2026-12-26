"use client";

import React from "react";
import { BadgeCheck } from "lucide-react";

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
