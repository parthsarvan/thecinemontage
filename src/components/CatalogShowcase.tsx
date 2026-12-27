import React from "react";
import Link from "next/link";
import { Award, Film, Tv, Users, Sparkles } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { PUBLIC_FEED_SELECT, toPublicCardTitle } from "@/lib/serializers";
import { getVerdict, type MediaType } from "@/lib/scoring";
import { buildHomeFeed } from "@/lib/feed";
import { HeroBanner } from "./HeroBanner";
import { PosterRow } from "./PosterRow";
import { HomeWatchlistRow } from "./HomeWatchlistRow";
import { TonightsPickWidget } from "./TonightsPickWidget";

interface CatalogShowcaseProps {
  mode: "ALL" | MediaType;
}

export async function CatalogShowcase({ mode }: CatalogShowcaseProps) {
  const where = mode === "ALL" ? {} : { type: mode };
  const allDbTitles = await prisma.title.findMany({
    where,
    select: PUBLIC_FEED_SELECT,
    orderBy: [{ releaseDate: "desc" }, { createdAt: "desc" }],
  });

  const titles = allDbTitles.map((row) =>
    toPublicCardTitle(row, { includeCompactSeasons: true })
  );
  const feed = buildHomeFeed(titles);

  const isMovieOnly = mode === "MOVIE";
  const isSeriesOnly = mode === "TV_SERIES";
  const exploreTypeQuery = mode === "ALL" ? "" : `type=${mode}&`;
  const exploreLatestHref = `/explore?${exploreTypeQuery}window=30d`;

  const latestHeading = isMovieOnly
    ? "Latest Movies on theCineMontage"
    : isSeriesOnly
      ? "Latest TV Series on theCineMontage"
      : "Latest on theCineMontage";

  const premiumHeading = isMovieOnly
    ? "IMAX, Dolby, 3D & 4DX Must-Watches"
    : isSeriesOnly
      ? "4K Big-TV Must-Binges"
      : "IMAX, Dolby & 4K Must-Watches";

  const topRatedHeading = isMovieOnly
    ? "Top Rated Movies by Stars (4.0 – 5.0)"
    : isSeriesOnly
      ? "Top Rated TV Series by Stars (4.0 – 5.0)"
      : "Top Rated by Stars (4.0 – 5.0)";

  const bigScreenHeading = isMovieOnly
    ? "Big Screen Recommended (3.5 – 3.7)"
    : isSeriesOnly
      ? "Big-Screen Binge Worthy (3.5 – 3.7)"
      : "Big Screen & Big TV Picks (3.5 – 3.7)";

  return (
    <div className="pb-12">
      {feed.heroTitles.length > 0 ? (
        <HeroBanner featured={feed.heroTitles} />
      ) : (
        <section className="pt-32 pb-20 px-6 text-center max-w-2xl mx-auto">
          <h1 className="text-4xl font-black text-white">
            {isMovieOnly
              ? "No Movies Published Yet"
              : isSeriesOnly
                ? "No TV Series Published Yet"
                : "Welcome to theCineMontage"}
          </h1>
          <p className="mt-4 text-zinc-400">
            Sign in to Admin Studio to pull or publish{" "}
            {isSeriesOnly ? "TV series" : isMovieOnly ? "movies" : "titles"}.
          </p>
          <Link
            href="/admin"
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-yellow-400 px-6 py-3 text-sm font-bold text-black hover:bg-yellow-300 transition"
          >
            Open Admin Studio
          </Link>
        </section>
      )}

      {/* Consistent Netflix-Style Carousels across Home, Movies & TV Series */}
      <div className="space-y-11 mt-6">
        {/* Row 1: Real Latest (Last 30 Days & Current Year) */}
        <PosterRow
          heading={latestHeading}
          subtitle={
            feed.latest30DayCount > feed.latestTitles.length
              ? `Showing ${feed.latestTitles.length} of ${feed.latest30DayCount} from the last 30 days · tap See All →`
              : feed.latest30DayCount >= 14
                ? `${feed.latest30DayCount} new releases from the last 30 days`
                : feed.latest30DayCount > 0
                  ? `Real latest releases — ${feed.latest30DayCount} from the last 30 days & this year`
                  : `Newest ${isSeriesOnly ? "TV Series" : isMovieOnly ? "Movies" : "Movies & TV Series"} sorted by release date`
          }
          titles={feed.latestTitles}
          seeAllHref={exploreLatestHref}
        />

        {/* Coming Soon Row — Tap Notify Me to get alerted when reviewed */}
        {feed.upcomingTitles.length > 0 && (
          <PosterRow
            heading={
              isMovieOnly
                ? "Coming Soon — Upcoming Movies"
                : isSeriesOnly
                  ? "Coming Soon — Upcoming TV Series"
                  : "Coming Soon on theCineMontage"
            }
            subtitle="Tap Notify Me on any release — we'll alert you the moment The Founder's Cut drops"
            titles={feed.upcomingTitles}
            seeAllHref={`/explore?${exploreTypeQuery}status=upcoming`}
          />
        )}

        {/* Tonight's Pick — 10-Second Platform + Mood + Verdict Finder */}
        <TonightsPickWidget defaultType={mode} />

        {/* Member Watchlist (filtered to Movies / Series / All automatically) */}
        <HomeWatchlistRow mediaType={mode === "ALL" ? undefined : mode} />

        {/* Row 2: IMAX, Dolby & 4K Must-Watches (Last 60 Days, Newest -> Oldest) */}
        <PosterRow
          heading={premiumHeading}
          subtitle={
            feed.premium60DayCount > 0
              ? "4.0 – 5.0 standouts from the last 60 days — newest to oldest"
              : "Newest 4.0 – 5.0 standouts — newest to oldest"
          }
          titles={feed.premiumRecentTitles}
          seeAllHref={
            feed.premium60DayCount > 0
              ? `/explore?${exploreTypeQuery}tier=premium&window=60d`
              : `/explore?${exploreTypeQuery}tier=premium`
          }
        />

        {/* Row 3: Ranked by Stars (4.0 - 5.0) */}
        <PosterRow
          heading={topRatedHeading}
          subtitle={`Highest-scored ${isSeriesOnly ? "TV series" : isMovieOnly ? "movies" : "movies & TV series"} across the catalog`}
          titles={feed.topRatedTitles}
          seeAllHref={`/explore?${exploreTypeQuery}tier=premium`}
        />

        {/* Row 4: Ranked by Stars (3.5 - 3.7) */}
        <PosterRow
          heading={bigScreenHeading}
          subtitle={
            isSeriesOnly
              ? "Clear your schedule — top 3.5 – 3.7 big-TV binges ranked by stars"
              : isMovieOnly
                ? "Grab your popcorn — top 3.5 – 3.7 theater films ranked by stars"
                : "Strong theater-worthy films & big-screen binges ranked by stars"
          }
          titles={feed.bigScreenPicks}
          seeAllHref={`/explore?${exploreTypeQuery}tier=theater`}
        />

        {/* On Home only: dedicated Movies & TV Series category carousels */}
        {mode === "ALL" && (
          <>
            <PosterRow
              heading="Movies"
              subtitle="Newest theatrical & streaming films"
              titles={feed.movies}
              seeAllHref="/movies"
            />

            <PosterRow
              heading="TV Series"
              subtitle="Newest series & binge verdicts"
              titles={feed.tvSeries}
              seeAllHref="/series"
            />
          </>
        )}

        {/* On Movies or Series dedicated pages: show distinct 3.0-3.3 and 2.0-2.7 star tiers */}
        {mode !== "ALL" ? (
          <>
            <PosterRow
              heading={
                isSeriesOnly
                  ? "Easy Weekend Watches (3.0 – 3.3)"
                  : "Theater or Couch Picks (3.0 – 3.3)"
              }
              subtitle={
                isSeriesOnly
                  ? "TV or tablet ready — ranked by stars"
                  : "Works great in theater or at home — ranked by stars"
              }
              titles={feed.flexPicks}
              seeAllHref={`/explore?${exploreTypeQuery}tier=flex`}
            />

            <PosterRow
              heading={
                isSeriesOnly
                  ? "Optional Watches (2.0 – 2.7)"
                  : "Couch Night Watches (2.0 – 2.7)"
              }
              subtitle={
                isSeriesOnly
                  ? "Watch only if you're out of shows — ranked by stars"
                  : "Skip the ticket and save it for couch night — ranked by stars"
              }
              titles={feed.homeOnlyPicks}
              seeAllHref={`/explore?${exploreTypeQuery}tier=home`}
            />
          </>
        ) : (
          <PosterRow
            heading="Couch Night & Weekend Watches (2.0 – 3.3)"
            subtitle="Easy home & weekend watches ranked by stars"
            titles={feed.couchAndWeekend}
            seeAllHref="/explore?tier=home"
          />
        )}
      </div>

      {/* Verdict Guide Section */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-20">
        <div className="rounded-3xl border border-white/10 bg-gradient-to-br from-[#121521] via-[#0d1018] to-[#0a0c12] p-6 sm:p-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-yellow-400">
                <Sparkles className="h-3.5 w-3.5" />
                The CineMontage Guide
              </span>
              <h2 className="mt-2 text-2xl sm:text-3xl font-black tracking-tight text-white">
                Three Perspectives. One Honest Scale.
              </h2>
              <p className="mt-2 text-sm text-zinc-400 max-w-2xl">
                Every title carries{" "}
                <strong className="text-yellow-300">
                  The Founder&apos;s Cut
                </strong>
                ,{" "}
                <strong className="text-purple-300">Approved Critics</strong>{" "}
                (merit-based, never paid), and{" "}
                <strong className="text-indigo-300">The Room</strong> (our
                audience community score) — all on one stepped 0–5 scale so you
                always know exactly{" "}
                <em className="text-zinc-200 not-italic font-semibold">
                  where
                </em>{" "}
                to watch.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-yellow-400/30 bg-yellow-400/10 px-3 py-1.5 font-semibold text-yellow-300">
                <Award className="h-3.5 w-3.5" /> The Founder&apos;s Cut
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-400/35 bg-purple-500/15 px-3 py-1.5 font-semibold text-purple-200">
                <Sparkles className="h-3.5 w-3.5" /> Approved Critics
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3 py-1.5 font-semibold text-indigo-300">
                <Users className="h-3.5 w-3.5" /> The Room
              </span>
            </div>
          </div>

          <div
            className={`grid grid-cols-1 ${
              mode === "ALL" ? "lg:grid-cols-2" : ""
            } gap-6`}
          >
            {(mode === "ALL" || mode === "MOVIE") && (
              <div className="rounded-2xl border border-white/10 bg-black/30 p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-white mb-1">
                  <Film className="h-4 w-4 text-yellow-400" />
                  Movie Watch Verdicts
                </div>
                {[
                  { range: "4 – 5", sampleScore: 4.5 },
                  { range: "3.5 – 3.7", sampleScore: 3.5 },
                  { range: "3 – 3.3", sampleScore: 3 },
                  { range: "2 – 2.7", sampleScore: 2.5 },
                  { range: "0 – 1.7", sampleScore: 1 },
                ].map((row) => {
                  const v = getVerdict(row.sampleScore, "MOVIE");
                  return (
                    <div
                      key={row.range}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 rounded-xl border border-white/5 bg-white/[0.02] px-3.5 py-2.5 text-xs"
                    >
                      <span
                        className={`self-start sm:self-auto shrink-0 rounded-md border px-2 py-0.5 font-black tabular-nums ${v.badgeClass}`}
                      >
                        {row.range}
                      </span>
                      <span className="text-zinc-200 sm:text-right font-semibold">
                        {v.message}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {(mode === "ALL" || mode === "TV_SERIES") && (
              <div className="rounded-2xl border border-white/10 bg-black/30 p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-white mb-1">
                  <Tv className="h-4 w-4 text-indigo-400" />
                  TV Series Verdicts
                </div>
                {[
                  { range: "4 – 5", sampleScore: 4.5 },
                  { range: "3.5 – 3.7", sampleScore: 3.5 },
                  { range: "3 – 3.3", sampleScore: 3 },
                  { range: "2 – 2.7", sampleScore: 2.5 },
                  { range: "0 – 1.7", sampleScore: 1 },
                ].map((row) => {
                  const v = getVerdict(row.sampleScore, "TV_SERIES");
                  return (
                    <div
                      key={row.range}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 rounded-xl border border-white/5 bg-white/[0.02] px-3.5 py-2.5 text-xs"
                    >
                      <span
                        className={`self-start sm:self-auto shrink-0 rounded-md border px-2 py-0.5 font-black tabular-nums ${v.badgeClass}`}
                      >
                        {row.range}
                      </span>
                      <span className="text-zinc-200 sm:text-right font-semibold">
                        {v.message}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
