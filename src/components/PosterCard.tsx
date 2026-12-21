"use client";

import React from "react";
import Link from "next/link";
import { Award, Users } from "lucide-react";
import type { PublicTitleDTO } from "@/lib/serializers";
import { formatScore } from "@/lib/scoring";

interface PosterCardProps {
  title: PublicTitleDTO;
  fluid?: boolean;
}

function formatCardRelease(
  releaseDate: string | null,
  releaseYear: number
): string {
  if (!releaseDate) return String(releaseYear);
  const parsed = new Date(`${releaseDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return String(releaseYear);
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function PosterCard({ title, fluid = false }: PosterCardProps) {
  return (
    <Link
      href={`/title/${title.slug}`}
      className={`group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#10131d] shadow-lg shadow-black/50 transition-all duration-300 hover:-translate-y-1 hover:border-yellow-400/50 hover:shadow-2xl hover:shadow-black/80 focus:outline-none ${
        fluid ? "w-full" : "w-[156px] sm:w-[198px] shrink-0 snap-start"
      }`}
    >
      {/* Clean, unobstructed 2:3 Poster Artwork */}
      <div className="relative aspect-[2/3] w-full overflow-hidden bg-[#151927]">
        <img
          src={title.posterUrl}
          alt={title.title}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          loading="lazy"
        />
      </div>

      {/* Structured Metadata Footer — Zero overlap with artwork */}
      <div className="flex flex-1 flex-col justify-between gap-2.5 p-3">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              {title.type === "TV_SERIES" ? "TV Series" : "Movie"} •{" "}
              {formatCardRelease(title.releaseDate, title.releaseYear)}
            </span>
            <span className="text-[10px] font-medium text-zinc-500 truncate">
              {title.language}
            </span>
          </div>

          <h3 className="mt-1 line-clamp-1 text-sm font-extrabold text-white group-hover:text-yellow-300 transition">
            {title.title}
          </h3>
        </div>

        <div className="space-y-2">
          {/* Scores Row: Founder's Cut + The Room */}
          <div className="flex items-center justify-between gap-1.5">
            <span
              title="The Founder's Cut"
              className="inline-flex items-center gap-1 rounded-md bg-yellow-400 px-2 py-0.5 text-xs font-black text-black tabular-nums"
            >
              <Award className="h-3 w-3" />
              {formatScore(title.foundersCutScore)}
            </span>

            {title.roomScore !== null ? (
              <span
                title="The Room (Public Score)"
                className="inline-flex items-center gap-1 rounded-md border border-indigo-400/30 bg-indigo-500/15 px-2 py-0.5 text-xs font-bold text-indigo-200 tabular-nums"
              >
                <Users className="h-3 w-3 text-indigo-300" />
                {formatScore(title.roomScore)}
              </span>
            ) : (
              <span className="text-[10px] font-medium text-zinc-500">
                No Room score
              </span>
            )}
          </div>

          {/* Dedicated Full-Width Verdict Tag */}
          <div
            className={`w-full truncate rounded-lg border px-2 py-1 text-center text-[11px] font-bold tracking-wide ${title.foundersCutVerdict.badgeClass}`}
          >
            {title.foundersCutVerdict.shortTag}
          </div>
        </div>
      </div>
    </Link>
  );
}
