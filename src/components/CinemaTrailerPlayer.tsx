"use client";

import React, { useState } from "react";
import { ExternalLink, Film, Play } from "lucide-react";

interface CinemaTrailerPlayerProps {
  trailerKey: string;
  title: string;
  backdropUrl: string | null;
}

export function CinemaTrailerPlayer({
  trailerKey,
  title,
  backdropUrl,
}: CinemaTrailerPlayerProps) {
  const [playing, setPlaying] = useState(false);

  const youtubeWatchUrl = `https://www.youtube.com/watch?v=${trailerKey}`;
  const embedUrl = `https://www.youtube-nocookie.com/embed/${trailerKey}?autoplay=1&controls=1&rel=0&iv_load_policy=3&playsinline=1`;

  return (
    <section className="space-y-4 max-w-4xl">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black tracking-tight text-white flex items-center gap-2">
            <Film className="h-5 w-5 text-yellow-400" />
            Official Trailer
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Watch the official preview for {title} in HD
          </p>
        </div>
        <a
          href={youtubeWatchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-zinc-300 hover:border-yellow-400/50 hover:text-yellow-300 transition shrink-0"
        >
          Watch on YouTube
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>

      <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/15 bg-black shadow-2xl shadow-black/70">
        {playing ? (
          <iframe
            src={embedUrl}
            title={`${title} — Official Trailer`}
            className="h-full w-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            className="group relative h-full w-full text-left cursor-pointer focus:outline-none"
            aria-label={`Play official trailer for ${title}`}
          >
            <img
              src={
                backdropUrl ||
                `https://i.ytimg.com/vi/${trailerKey}/hqdefault.jpg`
              }
              alt={`${title} trailer preview`}
              className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/20 group-hover:via-black/25 transition" />

            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-4">
              <span className="flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full bg-yellow-400 text-black shadow-2xl shadow-yellow-500/40 ring-8 ring-yellow-400/20 transition-transform duration-300 group-hover:scale-110 group-hover:bg-yellow-300">
                <Play className="h-7 w-7 sm:h-9 sm:w-9 fill-black ml-1" />
              </span>
              <span
                data-keep-dark="true"
                className="rounded-full border border-white/25 bg-black/75 px-4 py-1.5 text-xs sm:text-sm font-bold text-white backdrop-blur-md shadow-lg"
              >
                Play Official Trailer
              </span>
            </div>
          </button>
        )}
      </div>
    </section>
  );
}
