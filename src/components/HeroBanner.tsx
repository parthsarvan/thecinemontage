"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Award, Users, ArrowRight, Sparkles, Star } from "lucide-react";
import type { PublicTitleDTO } from "@/lib/serializers";
import { formatScore } from "@/lib/scoring";

interface HeroBannerProps {
  featured: PublicTitleDTO[];
}

export function HeroBanner({ featured }: HeroBannerProps) {
  const [index, setIndex] = useState(0);
  const [isVisible, setIsVisible] = useState(true);
  const [isHovered, setIsHovered] = useState(false);
  const sectionRef = useRef<HTMLElement | null>(null);

  // Pause auto-rotation whenever the hero is scrolled out of view so it never churns off-screen
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsVisible(entry.isIntersecting);
      },
      { threshold: 0.25 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (featured.length <= 1 || !isVisible || isHovered) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % featured.length);
    }, 8000);
    return () => clearInterval(timer);
  }, [featured.length, isVisible, isHovered]);

  if (featured.length === 0) return null;

  const active = featured[index] ?? featured[0];
  const bgImage = active.backdropUrl || active.posterUrl;

  return (
    <section
      ref={sectionRef}
      data-cinema-hero="true"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="relative w-full h-[580px] sm:h-[630px] lg:h-[670px] flex items-end overflow-hidden pt-20 pb-9 sm:pb-12"
    >
      {/* Backdrop artwork */}
      <div className="absolute inset-0">
        <img
          src={bgImage}
          alt={active.title}
          className="h-full w-full object-cover object-center scale-105 opacity-55 transition-all duration-700"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#08090d] via-[#08090d]/80 to-[#08090d]/20" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#08090d] via-[#08090d]/35 to-black/50" />
      </div>

      {/* Content */}
      <div className="relative z-10 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl space-y-4">
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-yellow-400/20 border border-yellow-400/40 px-3 py-1 text-yellow-300 uppercase tracking-wider">
              <Sparkles className="h-3.5 w-3.5" />
              Featured {active.type === "TV_SERIES" ? "TV Series" : "Film"}
            </span>
            <span className="text-zinc-300">{active.releaseYear}</span>
            {active.runtime && (
              <>
                <span className="text-zinc-600">•</span>
                <span className="text-zinc-300">{active.runtime}</span>
              </>
            )}
            <span className="text-zinc-600">•</span>
            <span className="text-zinc-300">{active.language}</span>
          </div>

          <h2 className="text-3xl sm:text-5xl lg:text-[54px] font-black tracking-tight text-white leading-[1.06] line-clamp-2">
            {active.title}
          </h2>

          <p className="text-sm sm:text-base text-zinc-300 leading-relaxed line-clamp-2 max-w-2xl">
            {active.intro}
          </p>

          {/* 3-Pillar Score Cards: Fixed single-row grid on sm+ so height never changes between slides */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 pt-1 max-w-3xl">
            <div className="flex items-center gap-3 rounded-xl border border-yellow-400/35 bg-black/70 backdrop-blur-xl px-3.5 py-2.5">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg font-black text-base shadow-lg tabular-nums ${active.foundersCutVerdict.scoreBgClass}`}
              >
                {formatScore(active.foundersCutScore)}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-yellow-400">
                  <Award className="h-3 w-3 shrink-0" />
                  <span className="truncate">The Founder&apos;s Cut</span>
                </div>
                <p
                  className={`text-xs font-semibold mt-0.5 truncate ${active.foundersCutVerdict.accentText}`}
                >
                  {active.foundersCutVerdict.shortTag}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-purple-400/25 bg-black/60 backdrop-blur-xl px-3.5 py-2.5">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg font-black text-base tabular-nums ${
                  active.criticVerdict
                    ? active.criticVerdict.scoreBgClass
                    : "bg-purple-500/20 border border-purple-400/30 text-purple-200"
                }`}
              >
                {active.criticScore !== null ? formatScore(active.criticScore) : "—"}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-purple-300">
                  <Star className="h-3 w-3 shrink-0 fill-purple-400 text-purple-300" />
                  Critics
                </div>
                <p className="text-xs text-zinc-300 mt-0.5 truncate">
                  {active.criticReviewCount > 0
                    ? `${active.criticReviewCount} approved ${
                        active.criticReviewCount === 1 ? "critic" : "critics"
                      }`
                    : "No critic reviews yet"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-white/15 bg-black/60 backdrop-blur-xl px-3.5 py-2.5">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg font-black text-base tabular-nums ${
                  active.roomVerdict
                    ? active.roomVerdict.scoreBgClass
                    : "bg-indigo-500/20 border border-indigo-400/30 text-indigo-200"
                }`}
              >
                {active.roomScore !== null ? formatScore(active.roomScore) : "—"}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                  <Users className="h-3 w-3 shrink-0" />
                  The Room
                </div>
                <p className="text-xs text-zinc-300 mt-0.5 truncate">
                  {active.roomReviewCount > 0
                    ? `${active.roomReviewCount} audience ${
                        active.roomReviewCount === 1 ? "review" : "reviews"
                      }`
                    : "Be the first to rate"}
                </p>
              </div>
            </div>
          </div>

          {/* CTA + Slide selector */}
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <Link
              href={`/title/${active.slug}`}
              className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-black hover:bg-yellow-400 transition shadow-lg"
            >
              Open Full Review
              <ArrowRight className="h-4 w-4" />
            </Link>

            {featured.length > 1 && (
              <div className="flex items-center gap-2 ml-2">
                {featured.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setIndex(idx)}
                    aria-label={`Show ${item.title}`}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      idx === index
                        ? "w-8 bg-yellow-400"
                        : "w-2 bg-white/30 hover:bg-white/60"
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
