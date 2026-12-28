"use client";

import React, { useRef } from "react";
import Link from "next/link";
import { Award, ChevronLeft, ChevronRight, Star } from "lucide-react";
import type { PublicTitleDTO } from "@/lib/serializers";
import { PosterCard } from "./PosterCard";

interface PosterRowProps {
  heading: string;
  subtitle?: string;
  titles: PublicTitleDTO[];
  seeAllHref?: string;
  accent?: "default" | "critic" | "founder";
}

export function PosterRow({
  heading,
  subtitle,
  titles,
  seeAllHref,
  accent = "default",
}: PosterRowProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const isCritic = accent === "critic";
  const isFounder = accent === "founder";

  if (titles.length === 0) return null;

  const scrollByAmount = (direction: "left" | "right") => {
    if (!scrollRef.current) return;
    const distance = scrollRef.current.clientWidth * 0.78;
    scrollRef.current.scrollBy({
      left: direction === "left" ? -distance : distance,
      behavior: "smooth",
    });
  };

  return (
    <section className="relative space-y-3.5">
      <div className="flex items-end justify-between gap-4 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            {isCritic && (
              <span className="inline-flex items-center gap-1 rounded-full border border-purple-400/40 bg-purple-500/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-purple-200">
                <Star className="h-2.5 w-2.5 fill-current" />
                Approved Critics
              </span>
            )}
            {isFounder && (
              <span className="inline-flex items-center gap-1 rounded-full border border-yellow-400/40 bg-yellow-400/15 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-yellow-300">
                <Award className="h-2.5 w-2.5" />
                theCineMontage
              </span>
            )}
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
              {heading}
            </h2>
          </div>
          {subtitle && (
            <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-2">
          {seeAllHref && (
            <Link
              href={seeAllHref}
              className={`text-xs font-semibold transition mr-1 ${
                isCritic
                  ? "text-purple-300 hover:text-purple-200"
                  : "text-yellow-400 hover:text-yellow-300"
              }`}
            >
              See All →
            </Link>
          )}
          <button
            type="button"
            onClick={() => scrollByAmount("left")}
            className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/15 hover:text-white transition cursor-pointer"
            aria-label="Scroll left"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollByAmount("right")}
            className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/15 hover:text-white transition cursor-pointer"
            aria-label="Scroll right"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto">
        <div
          ref={scrollRef}
          className="no-scrollbar flex gap-3.5 sm:gap-4 overflow-x-auto snap-x snap-mandatory scroll-pl-4 sm:scroll-pl-6 px-4 sm:px-6 lg:px-8 pb-3 pt-1"
        >
          {titles.map((item) => (
            <PosterCard
              key={item.id}
              title={item}
              highlightSource={isCritic ? "critics" : "founders"}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
