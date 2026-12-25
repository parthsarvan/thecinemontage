import React from "react";

export const APP_STORE_ID = "6850452621";
export const APP_STORE_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;

interface AppStoreBadgeProps {
  variant?: "default" | "compact" | "fullWidth";
  className?: string;
}

export function AppStoreBadge({
  variant = "default",
  className = "",
}: AppStoreBadgeProps) {
  const appleIcon = (
    <svg
      viewBox="0 0 384 512"
      aria-hidden="true"
      className={variant === "compact" ? "h-4 w-4 fill-current shrink-0" : "h-5 w-5 fill-current shrink-0"}
    >
      <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
    </svg>
  );

  if (variant === "compact") {
    return (
      <a
        href={APP_STORE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={`inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-xs font-semibold text-white hover:border-yellow-400/50 hover:bg-white/12 transition ${className}`}
      >
        {appleIcon}
        <span>iOS App</span>
      </a>
    );
  }

  return (
    <a
      href={APP_STORE_URL}
      target="_blank"
      rel="noopener noreferrer"
      data-keep-dark="true"
      className={`inline-flex items-center justify-center gap-2.5 rounded-xl border border-white/20 bg-[#0b0d12] px-4 py-2 text-white shadow-md shadow-black/25 hover:border-yellow-400/60 hover:bg-zinc-900 transition shrink-0 ${
        variant === "fullWidth" ? "w-full py-2.5" : ""
      } ${className}`}
    >
      {appleIcon}
      <span className="flex flex-col items-start leading-none">
        <span className="text-[9px] font-medium tracking-wide text-zinc-300">
          Download on the
        </span>
        <span className="mt-0.5 text-sm font-bold tracking-tight text-white">
          App Store
        </span>
      </span>
    </a>
  );
}
