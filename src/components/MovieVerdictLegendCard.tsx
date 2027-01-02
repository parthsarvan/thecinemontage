"use client";

import React, { useState } from "react";
import { Film } from "lucide-react";
import { getVerdict } from "@/lib/scoring";

const SCORE_BANDS = [
  { range: "4.0+", sampleScore: 4.5 },
  { range: "3.5+", sampleScore: 3.5 },
  { range: "3.0+", sampleScore: 3 },
  { range: "2.0+", sampleScore: 2.5 },
  { range: "Below 2.0", sampleScore: 1 },
] as const;

export function MovieVerdictLegendCard() {
  const [context, setContext] = useState<"theaters" | "streaming">("theaters");
  const isStreaming = context === "streaming";

  return (
    <div className="rounded-2xl border border-white/10 bg-black/30 p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Film className="h-4 w-4 text-yellow-400" />
            Movie Watch Verdicts
          </div>
          <p className="text-[11px] text-zinc-400">
            Automatically switches to Streaming &amp; Home tags once a movie leaves cinemas.
          </p>
        </div>

        <div
          className="inline-flex items-center gap-0.5 rounded-full border border-white/10 bg-[#10131d] p-0.5"
          role="group"
          aria-label="Movie verdict context"
        >
          <button
            type="button"
            onClick={() => setContext("theaters")}
            className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer whitespace-nowrap ${
              !isStreaming
                ? "bg-emerald-400/20 text-emerald-200 border border-emerald-400/40"
                : "text-zinc-400 hover:text-white border border-transparent"
            }`}
          >
            In Theaters
          </button>
          <button
            type="button"
            onClick={() => setContext("streaming")}
            className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer whitespace-nowrap ${
              isStreaming
                ? "bg-yellow-400/20 text-yellow-200 border border-yellow-400/40"
                : "text-zinc-400 hover:text-white border border-transparent"
            }`}
          >
            Streaming &amp; Home
          </button>
        </div>
      </div>

      {SCORE_BANDS.map((row) => {
        const v = getVerdict(row.sampleScore, "MOVIE", { isClassic: isStreaming });
        return (
          <div
            key={row.range}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 rounded-xl border border-white/5 bg-white/[0.02] px-3.5 py-2.5 text-xs"
          >
            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`rounded-md border px-2 py-0.5 font-black tabular-nums ${v.badgeClass}`}
              >
                {row.range}
              </span>
              <span className="text-[11px] font-bold text-zinc-400">
                {v.shortTag}
              </span>
            </div>
            <span className="text-zinc-200 sm:text-right font-semibold">
              {v.message}
            </span>
          </div>
        );
      })}
    </div>
  );
}
