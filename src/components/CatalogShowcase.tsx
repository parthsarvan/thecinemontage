import React from "react";
import Link from "next/link";
import { Award, Film, Tv, Users, Sparkles } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { PUBLIC_FEED_SELECT, toPublicCardTitle } from "@/lib/serializers";
import { getVerdict, type MediaType } from "@/lib/scoring";
import { buildHomeFeed, getReleaseTimestamp } from "@/lib/feed";
import { getServerTicketRegion } from "@/lib/serverRegion";
import { InTheatersSpotlightGrid } from "./InTheatersSpotlightGrid";
import { PosterRow } from "./PosterRow";
import { HomeWatchlistRow } from "./HomeWatchlistRow";
import { TonightsPickWidget } from "./TonightsPickWidget";

interface CatalogShowcaseProps {
  mode: "ALL" | MediaType;
}

export async function CatalogShowcase({ mode }: CatalogShowcaseProps) {
  const where = mode === "ALL" ? {} : { type: mode };
  const [allDbTitles, initialRegion] = await Promise.all([
    prisma.title.findMany({
      where,
      select: PUBLIC_FEED_SELECT,
      orderBy: [{ releaseDate: "desc" }, { createdAt: "desc" }],
    }),
    getServerTicketRegion(),
  ]);

  const titles = allDbTitles.map((row) =>
    toPublicCardTitle(row, { includeCompactSeasons: true })
  );
  const feed = buildHomeFeed(titles);

  // Server-precompute default Tonight's Pick (minScore >= 3.5, any platform/mood)
  // so jumping to #tonights-pick renders 4 real cards immediately with zero loading flash.
  const initialTonightsCandidates =
    mode === "ALL"
      ? titles
          .filter((t) => !t.isUpcoming && t.foundersCutScore >= 3.5)
          .sort((a, b) => {
            if (Math.abs(b.foundersCutScore - a.foundersCutScore) > 1e-6) {
              return b.foundersCutScore - a.foundersCutScore;
            }
            return getReleaseTimestamp(b) - getReleaseTimestamp(a);
          })
      : [];
  const initialTonightsPicks = initialTonightsCandidates.slice(0, 24);
  const initialTonightsTotal = initialTonightsCandidates.length;

  const isMovieOnly = mode === "MOVIE";
  const isSeriesOnly = mode === "TV_SERIES";
  const exploreTypeQuery = mode === "ALL" ? "" : `type=${mode}&`;
  const exploreLatestHref = `/explore?${exploreTypeQuery}window=30d`;

  const latestHeading = isMovieOnly
    ? "Latest Movies on theCineMontage"
    : isSeriesOnly
      ? "Latest TV Series on theCineMontage"
      : "Latest on theCineMontage";

  const criticMustWatchHeading = isMovieOnly
    ? "Critics' Must-Watch Movies (4.0+)"
    : isSeriesOnly
      ? "Critics' Must-Binge TV Series (4.0+)"
      : "Critics' Must-Watches (4.0+)";

  const criticBigScreenHeading = isMovieOnly
    ? "Critics' Big Screen Picks (3.5+)"
    : isSeriesOnly
      ? "Critics' Big-Screen Binge Picks (3.5+)"
      : "Critics' Big Screen & Big TV Picks (3.5+)";

  const criticWeekendHeading = isSeriesOnly
    ? "Critics' Easy Weekend Picks (3.0+)"
    : isMovieOnly
      ? "Critics' Theater or Couch Picks (3.0+)"
      : "Critics' Theater & Weekend Picks (3.0+)";

  const premiumHeading = isMovieOnly
    ? "IMAX & Must-Watch Movies (4.0+)"
    : isSeriesOnly
      ? "4K Big-TV Must-Binges (4.0+)"
      : "IMAX, 4K & Must-Watches (4.0+)";

  const bigScreenHeading = isMovieOnly
    ? "Big Screen Picks (3.5+)"
    : isSeriesOnly
      ? "Big-Screen Binge Worthy (3.5+)"
      : "Big Screen & Big TV Picks (3.5+)";

  const flexHeading = isSeriesOnly
    ? "Easy Weekend Watches (3.0+)"
    : "Theater or Couch Picks (3.0+)";

  const homeHeading = isMovieOnly
    ? "Couch Night Watches (2.0+)"
    : isSeriesOnly
      ? "Optional Watches (2.0+)"
      : "Couch Night & Optional Watches (2.0+)";

  const skipHeading = isMovieOnly
    ? "Hard Passes (Below 2.0)"
    : isSeriesOnly
      ? "Leave It on the Shelf (Below 2.0)"
      : "Hard Passes — Skip These (Below 2.0)";

  return (
    <div className="pb-12">
      {titles.length === 0 ? (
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
      ) : !isSeriesOnly && feed.inTheatersTitles.length > 0 ? (
        /* Home & Movies: 2-row Movies in Theaters + Smart Visible-Only Deduped Latest on theCineMontage */
        <InTheatersSpotlightGrid
          movies={feed.inTheatersTitles}
          isMovieOnly={isMovieOnly}
          initialRegion={initialRegion}
          latestSection={{
            heading: latestHeading,
            titles: feed.latestTitles,
            latest30DayCount: feed.latest30DayCount,
            seeAllHref: exploreLatestHref,
            isMovieOnly,
          }}
        />
      ) : (
        /* TV Series (or fallback if no theatrical titles): Clean compact SEO H1 strip directly into Latest */
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-20 sm:pt-24 md:pt-28">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#0e111b]/80 px-4 py-2.5">
            <h1 className="text-xs sm:text-sm font-extrabold tracking-tight text-zinc-100">
              {isSeriesOnly
                ? "100% Ad-Free TV Series Verdicts — 4K Must-Binges, Weekend Watches & Per-Season Scores."
                : isMovieOnly
                  ? "100% Ad-Free Movie Verdicts — Know if it’s IMAX, Big Screen, Couch Night, or a Hard Pass in 10 seconds."
                  : "100% Ad-Free Movie & TV Verdicts in 10 Seconds — Three Perspectives, One Honest 0–5 Scale."}
            </h1>
            <Link
              href="/why-cinemontage"
              className="shrink-0 text-[11px] font-bold text-yellow-300 hover:text-yellow-200 transition whitespace-nowrap"
            >
              How our 0–5 scale works →
            </Link>
          </div>
        </div>
      )}

      {/* Clean Non-Overlapping Carousels across Home, Movies & TV Series */}
      <div className="space-y-11 mt-8">
        {/* Row 1: Standalone Latest on TV Series (or fallback when no Movies in Theaters grid is shown) */}
        {(isSeriesOnly || feed.inTheatersTitles.length === 0) && (
          <PosterRow
            heading={latestHeading}
            subtitle={
              feed.latest30DayCount > feed.latestTitles.length
                ? `Showing ${Math.min(30, feed.latestTitles.length)} of ${feed.latest30DayCount} from the last 30 days · tap See All →`
                : feed.latest30DayCount >= 14
                  ? `${feed.latest30DayCount} new releases from the last 30 days`
                  : feed.latest30DayCount > 0
                    ? `Real latest releases — ${feed.latest30DayCount} from the last 30 days & this year`
                    : `Newest ${isSeriesOnly ? "TV Series" : isMovieOnly ? "Streaming & Digital Movies" : "Movies & TV Series"} sorted by release date`
            }
            titles={feed.latestTitles.slice(0, 30)}
            seeAllHref={exploreLatestHref}
          />
        )}

        {/* Row 2: Coming Soon (Next 60 Days, up to 30 tiles) */}
        {feed.upcomingTitles.length > 0 && (
          <PosterRow
            heading={
              isMovieOnly
                ? "Coming Soon — Upcoming Movies"
                : isSeriesOnly
                  ? "Coming Soon — Upcoming TV Series"
                  : "Coming Soon on theCineMontage"
            }
            subtitle={
              feed.upcoming60DayCount > feed.upcomingTitles.length
                ? `Showing ${feed.upcomingTitles.length} of ${feed.upcoming60DayCount} releasing in the next 60 days · tap Notify Me`
                : "Releasing in the next 60 days — tap Notify Me to get alerted when The Founder's Cut drops"
            }
            titles={feed.upcomingTitles}
            seeAllHref={`/explore?${exploreTypeQuery}status=upcoming`}
          />
        )}

        {/* Member Watchlist (only shown if signed in with saved titles) */}
        <HomeWatchlistRow mediaType={mode === "ALL" ? undefined : mode} />

        {/* Row 4: Critics' Choice Tier 1 — 4.0 to 5.0 (20 tiles, purple-badged) */}
        {feed.criticMustWatchPicks.length > 0 && (
          <PosterRow
            accent="critic"
            heading={criticMustWatchHeading}
            subtitle={`Top-rated ${isSeriesOnly ? "TV series" : isMovieOnly ? "movies" : "movies & TV series"} from our Approved Critics panel — ranked by critics' score`}
            titles={feed.criticMustWatchPicks}
            seeAllHref={`/explore?${exploreTypeQuery}source=critics&tier=premium`}
          />
        )}

        {/* Row 5: Critics' Choice Tier 2 — 3.5 to 3.7 (20 tiles, purple-badged) */}
        {feed.criticBigScreenPicks.length > 0 && (
          <PosterRow
            accent="critic"
            heading={criticBigScreenHeading}
            subtitle={
              isSeriesOnly
                ? "Critics' 3.5 – 3.7 big-TV binges ranked by Approved Critics score"
                : isMovieOnly
                  ? "Critics' 3.5 – 3.7 theater-worthy films ranked by Approved Critics score"
                  : "Strong big-screen films & binges championed by Approved Critics"
            }
            titles={feed.criticBigScreenPicks}
            seeAllHref={`/explore?${exploreTypeQuery}source=critics&tier=theater`}
          />
        )}

        {/* Row 6: Critics' Choice Tier 3 — 3.0 to 3.3 (20 tiles, purple-badged) */}
        {feed.criticWeekendPicks.length > 0 && (
          <PosterRow
            accent="critic"
            heading={criticWeekendHeading}
            subtitle={
              isSeriesOnly
                ? "Critics' 3.0 – 3.3 easy weekend shows ranked by Approved Critics score"
                : isMovieOnly
                  ? "Critics' 3.0 – 3.3 solid theater or couch watches ranked by Approved Critics score"
                  : "Solid theater & weekend watches rated 3.0 – 3.3 by Approved Critics"
            }
            titles={feed.criticWeekendPicks}
            seeAllHref={`/explore?${exploreTypeQuery}source=critics&tier=flex`}
          />
        )}

        {/* Row 7: Founder's Cut Tier 1 — 4.0 to 5.0 (All-Time, 20 tiles) */}
        <PosterRow
          accent="founder"
          heading={premiumHeading}
          subtitle={`Highest-scored ${isSeriesOnly ? "TV series" : isMovieOnly ? "movies" : "movies & TV series"} across the catalog — ranked by theCineMontage (Founder's Cut)`}
          titles={feed.topRatedTitles}
          seeAllHref={`/explore?${exploreTypeQuery}tier=premium`}
        />

        {/* Row 8: Tier 2 — 3.5 to 3.7 (All-Time, 20 tiles) */}
        <PosterRow
          accent="founder"
          heading={bigScreenHeading}
          subtitle={
            isSeriesOnly
              ? "Clear your schedule — 3.5 – 3.7 big-TV binges ranked by theCineMontage (Founder's Cut)"
              : isMovieOnly
                ? "Grab your popcorn — 3.5 – 3.7 theater films ranked by theCineMontage (Founder's Cut)"
                : "Strong theater-worthy films & big-screen binges ranked by theCineMontage (Founder's Cut)"
          }
          titles={feed.bigScreenPicks}
          seeAllHref={`/explore?${exploreTypeQuery}tier=theater`}
        />

        {/* Row 9: Tier 3 — 3.0 to 3.3 (All-Time, 20 tiles) */}
        <PosterRow
          accent="founder"
          heading={flexHeading}
          subtitle={
            isSeriesOnly
              ? "TV or tablet ready — ranked by theCineMontage (Founder's Cut)"
              : isMovieOnly
                ? "Works great in theater or at home — ranked by theCineMontage (Founder's Cut)"
                : "Works great in theater, TV, or couch — ranked by theCineMontage (Founder's Cut)"
          }
          titles={feed.flexPicks}
          seeAllHref={`/explore?${exploreTypeQuery}tier=flex`}
        />

        {/* Row 10: Tier 4 — 2.0 to 2.7 (All-Time, 20 tiles) */}
        <PosterRow
          accent="founder"
          heading={homeHeading}
          subtitle={
            isSeriesOnly
              ? "Watch only if you're out of shows — ranked by theCineMontage (Founder's Cut)"
              : isMovieOnly
                ? "Skip the ticket and save it for couch night — ranked by theCineMontage (Founder's Cut)"
                : "Skip the ticket — save these for a casual couch night, ranked by theCineMontage (Founder's Cut)"
          }
          titles={feed.homeOnlyPicks}
          seeAllHref={`/explore?${exploreTypeQuery}tier=home`}
        />

        {/* Row 11: Tier 5 — 0 to 1.7 Hard Passes / Leave It on the Shelf (All-Time, 20 tiles) */}
        {feed.skipPicks.length > 0 && (
          <PosterRow
            accent="founder"
            heading={skipHeading}
            subtitle={
              isSeriesOnly
                ? "Leave it on the shelf — ranked by theCineMontage (Founder's Cut)"
                : isMovieOnly
                  ? "Protect your two hours — ranked by theCineMontage (Founder's Cut)"
                  : "Protect your time — ranked by theCineMontage (Founder's Cut)"
            }
            titles={feed.skipPicks}
            seeAllHref={`/explore?${exploreTypeQuery}tier=skip`}
          />
        )}

        {/* Row 8 (Home Only): Tonight's Pick — 10-Second Interactive Finder */}
        {mode === "ALL" && (
          <TonightsPickWidget
            defaultType="ALL"
            initialPicks={initialTonightsPicks}
            initialTotalMatches={initialTonightsTotal}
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
                to watch.{" "}
                <span className="text-zinc-500">
                  (Discrete 21-step scale: 0, 0.3, 0.5, 0.7, 1.0 … 5.0 — every
                  valid score maps cleanly into one band below.)
                </span>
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
                  { range: "4.0+", sampleScore: 4.5 },
                  { range: "3.5+", sampleScore: 3.5 },
                  { range: "3.0+", sampleScore: 3 },
                  { range: "2.0+", sampleScore: 2.5 },
                  { range: "Below 2.0", sampleScore: 1 },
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
                  { range: "4.0+", sampleScore: 4.5 },
                  { range: "3.5+", sampleScore: 3.5 },
                  { range: "3.0+", sampleScore: 3 },
                  { range: "2.0+", sampleScore: 2.5 },
                  { range: "Below 2.0", sampleScore: 1 },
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
