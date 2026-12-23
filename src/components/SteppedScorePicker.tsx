"use client";

import React from "react";
import {
  STEPPED_SCALE,
  formatScore,
  getVerdict,
  type MediaType,
} from "@/lib/scoring";

interface SteppedScorePickerProps {
  value: number;
  onChange: (score: number) => void;
  mediaType: MediaType;
  label?: string;
}

export function SteppedScorePicker({
  value,
  onChange,
  mediaType,
  label = "Select Score (CineMontage Scale)",
}: SteppedScorePickerProps) {
  const currentIndex = Math.max(
    0,
    STEPPED_SCALE.findIndex((s) => Math.abs(s - value) < 1e-6)
  );
  const verdict = getVerdict(value, mediaType);

  return (
    <div className="rounded-xl border border-white/10 bg-[#0b0d14] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          {label}
        </span>
        <div className="flex items-center gap-2">
          <span className="text-2xl font-black text-white tabular-nums">
            {formatScore(value)}
          </span>
          <span className="text-sm font-medium text-zinc-500">/ 5</span>
        </div>
      </div>

      {/* Smooth stepped range slider */}
      <div>
        <input
          type="range"
          min={0}
          max={STEPPED_SCALE.length - 1}
          step={1}
          value={currentIndex}
          onChange={(e) => onChange(STEPPED_SCALE[Number(e.target.value)])}
          className="w-full accent-yellow-400 cursor-pointer h-2 rounded-lg bg-zinc-800"
        />
      </div>

      {/* Clickable exact stepped pills — color-coded to 5-tier scale */}
      <div className="grid grid-cols-5 sm:grid-cols-7 gap-1.5">
        {STEPPED_SCALE.map((step) => {
          const active = Math.abs(step - value) < 1e-6;
          const stepVerdict = getVerdict(step, mediaType);
          return (
            <button
              key={step}
              type="button"
              onClick={() => onChange(step)}
              className={`rounded-md py-2 sm:py-1.5 text-xs font-bold tabular-nums transition cursor-pointer ${
                active
                  ? `${stepVerdict.scoreBgClass} shadow-sm scale-[1.05]`
                  : "bg-white/5 text-zinc-300 hover:bg-white/15 hover:text-white"
              }`}
            >
              {formatScore(step)}
            </button>
          );
        })}
      </div>

      {/* Live Verdict Preview */}
      <div
        className={`rounded-lg border px-3.5 py-2.5 text-xs font-semibold flex items-center justify-between gap-3 ${verdict.badgeClass}`}
      >
        <span>{verdict.message}</span>
        <span className="shrink-0 rounded bg-black/30 px-2 py-0.5 text-[10px] uppercase tracking-wider">
          {verdict.shortTag}
        </span>
      </div>
    </div>
  );
}
