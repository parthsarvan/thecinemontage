"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Search,
  Sparkles,
  Star,
} from "lucide-react";
import { withCriticReferralUtm } from "@/lib/critics";
import { UserAvatar } from "./UserAvatar";

export interface PublicCriticItem {
  id: string;
  href?: string;
  joinOrder: number;
  name: string;
  avatarUrl?: string | null;
  publication: string;
  publicationSlug?: string | null;
  contributorNames?: string[];
  platforms: string[];
  portfolioUrls: Array<{ url: string; label: string }>;
  reviewCount: number;
  avgScore: number | null;
  approvedDate: string;
}

type SortOption = "join_order" | "most_reviews" | "az";

const PAGE_SIZE = 24;

export function CriticsDirectoryClient({
  critics,
}: {
  critics: PublicCriticItem[];
}) {
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("join_order");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matched = q
      ? critics.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.publication.toLowerCase().includes(q) ||
            (c.contributorNames ?? []).some((n) => n.toLowerCase().includes(q))
        )
      : critics;

    const sorted = [...matched];
    if (sortBy === "join_order") {
      sorted.sort((a, b) => a.joinOrder - b.joinOrder);
    } else if (sortBy === "most_reviews") {
      sorted.sort((a, b) =>
        b.reviewCount !== a.reviewCount
          ? b.reviewCount - a.reviewCount
          : a.joinOrder - b.joinOrder
      );
    } else if (sortBy === "az") {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    }
    return sorted;
  }, [critics, search, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  if (critics.length === 0) {
    return (
      <section className="rounded-2xl border border-dashed border-purple-400/25 bg-purple-500/[0.04] p-10 text-center space-y-3">
        <Sparkles className="mx-auto h-7 w-7 text-purple-300" />
        <h2 className="text-lg font-black text-white">
          Our Founding Critics Panel Is Open
        </h2>
        <p className="text-xs sm:text-sm text-zinc-400 max-w-md mx-auto">
          Are you a film or TV reviewer publishing on Rotten Tomatoes, YouTube,
          Substack, or an independent blog? Apply to become one of our very
          first Founding Approved Critics.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      {/* Header + Compact Scalable Search & Sort Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="h-5 w-1 rounded-full bg-purple-400" />
          <h2 className="text-xl font-black tracking-tight text-white">
            Accredited Roster
          </h2>
          <span className="rounded-full border border-purple-400/30 bg-purple-500/15 px-2.5 py-0.5 text-xs font-bold text-purple-200 tabular-nums">
            {filtered.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search critic, publication..."
              className="w-full sm:w-52 rounded-full border border-white/10 bg-[#10131d] pl-8 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-purple-400/60 focus:outline-none"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as SortOption);
              setPage(1);
            }}
            aria-label="Sort critics"
            className="rounded-full border border-white/10 bg-[#10131d] px-3 py-1.5 text-xs font-semibold text-zinc-200 focus:border-purple-400/60 focus:outline-none cursor-pointer"
          >
            <option value="join_order">Join Order (#1 First)</option>
            <option value="most_reviews">Most Verdicts</option>
            <option value="az">Name (A–Z)</option>
          </select>
        </div>
      </div>

      {/* Unified 3-Column Roster Grid (Critics & Publications Together, #1, #2, #3...) */}
      {pageItems.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#10131d] py-10 text-center text-xs text-zinc-400">
          No critics matched &ldquo;{search}&rdquo;.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {pageItems.map((critic) => {
            const targetHref = critic.href ?? `/member/${critic.id}`;
            return (
              <article
                key={critic.id}
                className="group relative overflow-hidden rounded-2xl border border-purple-400/20 bg-gradient-to-br from-[#131626] via-[#0f121e] to-[#0b0d16] p-4 shadow-lg hover:border-purple-400/50 transition flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  {/* Compact Identity Row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Link href={targetHref} className="shrink-0">
                        <UserAvatar
                          name={critic.name}
                          avatarUrl={critic.avatarUrl}
                          sizeClass="h-10 w-10"
                          shapeClass="rounded-xl"
                          ringClass="ring-1 ring-purple-400/40"
                          gradientClass="bg-gradient-to-br from-purple-500 to-indigo-600"
                        />
                      </Link>
                      <div className="min-w-0">
                        <Link
                          href={targetHref}
                          className="flex items-center gap-1.5 group/link"
                        >
                          <h3 className="text-sm font-black text-white group-hover/link:text-yellow-300 transition truncate">
                            {critic.name}
                          </h3>
                          <Star className="h-3 w-3 shrink-0 fill-purple-400 text-purple-300" />
                        </Link>
                        {critic.publicationSlug ? (
                          <Link
                            href={`/publication/${critic.publicationSlug}`}
                            className="text-xs font-bold text-yellow-300/90 hover:text-yellow-200 hover:underline transition truncate block"
                          >
                            {critic.publication}
                          </Link>
                        ) : (
                          <Link
                            href={targetHref}
                            className="text-xs font-bold text-yellow-300/90 hover:text-yellow-200 transition truncate block"
                          >
                            {critic.publication}
                          </Link>
                        )}
                      </div>
                    </div>

                    <span
                      title={`#${critic.joinOrder} · Joined ${critic.approvedDate}`}
                      className="rounded-md border border-purple-400/30 bg-purple-500/15 px-1.5 py-0.5 text-[10px] font-black tabular-nums text-purple-200 shrink-0"
                    >
                      #{critic.joinOrder}
                    </span>
                  </div>

                  {/* Compact Portfolio Link Pills */}
                  {critic.portfolioUrls.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {critic.portfolioUrls.map((item) => (
                        <a
                          key={item.url}
                          href={withCriticReferralUtm(item.url)}
                          target="_blank"
                          rel="noopener"
                          className="inline-flex items-center gap-1 rounded-full border border-purple-400/25 bg-purple-500/10 px-2 py-0.5 text-[10px] font-bold text-purple-200 hover:bg-purple-500/20 hover:text-white transition max-w-full"
                        >
                          <span className="truncate">{item.label}</span>
                          <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                {/* Slim Footer Bar */}
                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-white/10 text-[11px]">
                  <div className="flex items-center gap-2 text-zinc-400 font-semibold">
                    <span>
                      <strong className="text-white tabular-nums">
                        {critic.reviewCount}
                      </strong>{" "}
                      {critic.reviewCount === 1 ? "verdict" : "verdicts"}
                    </span>
                    {critic.avgScore !== null && (
                      <span>
                        ·{" "}
                        <strong className="text-yellow-300 tabular-nums">
                          {critic.avgScore}/5
                        </strong>
                      </span>
                    )}
                  </div>

                  <Link
                    href={targetHref}
                    className="inline-flex items-center gap-1 font-extrabold text-yellow-300 hover:text-yellow-200 transition shrink-0"
                  >
                    View Reviews
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Auto-Pagination Controls (appears automatically when > 24 roster items) */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-4">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-bold text-zinc-200 hover:border-purple-400/50 hover:text-white disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </button>
          <span className="text-xs font-bold text-zinc-400 tabular-nums">
            Page {safePage} of {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-bold text-zinc-200 hover:border-purple-400/50 hover:text-white disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </section>
  );
}
