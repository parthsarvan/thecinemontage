"use client";

import React from "react";

interface UserAvatarProps {
  name: string;
  avatarUrl?: string | null;
  sizeClass?: string;
  textClass?: string;
  shapeClass?: string;
  ringClass?: string;
  gradientClass?: string;
}

export function UserAvatar({
  name,
  avatarUrl,
  sizeClass = "h-10 w-10",
  textClass = "text-xs",
  shapeClass = "rounded-full",
  ringClass = "ring-1 ring-white/15",
  gradientClass = "bg-gradient-to-br from-indigo-500 to-purple-600",
}: UserAvatarProps) {
  const initials = (name || "M").trim().slice(0, 2).toUpperCase();

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        className={`${sizeClass} ${shapeClass} ${ringClass} shrink-0 object-cover bg-[#141827]`}
        loading="lazy"
      />
    );
  }

  return (
    <div
      className={`flex ${sizeClass} ${shapeClass} ${ringClass} ${gradientClass} shrink-0 items-center justify-center ${textClass} font-black text-white uppercase`}
    >
      {initials}
    </div>
  );
}
