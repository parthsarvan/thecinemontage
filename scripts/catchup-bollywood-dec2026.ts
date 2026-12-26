import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { getTmdbFullDetails, discoverTmdbUpcoming } from "../src/lib/tmdb";
import {
  computeFoundersCutFromPlatforms,
  snapToSteppedScale,
} from "../src/lib/scoring";
import {
  generateCineMontageReview,
  generateSeasonReviewsWithGemini,
  isGeminiConfigured,
} from "../src/lib/aiReview";
import {
  calibrateSeasonsForSeries,
  isSeasonUpcoming,
  parseStoredSeasons,
} from "../src/lib/seasons";
import { slugifyTitle } from "../src/lib/slug";

/**
 * December 2026 Bollywood / Indian OTT TV Series Catch-Up + Upcoming Pull:
 * 1. Imports or refreshes major Dec 2026 Bollywood OTT series (Call Me Bae S2,
 *    O Saathi Re, Rangbaaz S4, Unaccustomed Earth, Panchayat S5) with full
 *    MDBList + TMDB scores, season-wise scores & Gemini reviews.
 * 2. Pulls any missing Upcoming Bollywood TV Series (skipping already-present ones).
 */

const TARGET_DEC_2026_SERIES: Array<{ name: string; tmdbId: number }> = [
  { name: "Call Me Bae", tmdbId: 238108 },
  { name: "O Saathi Re", tmdbId: 281722 },
  { name: "Rangbaaz", tmdbId: 85201 },
  { name: "Unaccustomed Earth", tmdbId: 289729 },
  { name: "Panchayat", tmdbId: 101352 },
];

function computeEffectiveReleaseDate(
  baseDateStr: string | null,
  seasons: Array<{ airDate: string | null }>
): Date | null {
  const base = baseDateStr ? new Date(`${baseDateStr}T00:00:00Z`) : null;
  const cutoff = new Date();
  cutoff.setUTCDate(cutoff.getUTCDate() + 3);
  const cutoffIso = cutoff.toISOString().slice(0, 10);

  const latest = seasons
    .map((s) => s.airDate)
    .filter((d): d is string => Boolean(d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= cutoffIso))
    .sort()
    .pop();

  if (latest) {
    const sDate = new Date(`${latest}T00:00:00Z`);
    if (!base || sDate.getTime() > base.getTime()) return sDate;
  }
  return base;
}

async function generateUniqueSlug(title: string, year: number): Promise<string> {
  const base = slugifyTitle(title, year);
  let slug = base;
  let n = 2;
  while (await prisma.title.findUnique({ where: { slug }, select: { id: true } })) {
    slug = `${base}-${n++}`;
  }
  return slug;
}

async function processReleasedSeries(target: { name: string; tmdbId: number }) {
  console.log(`\n→ Processing "${target.name}" (tmdbId=${target.tmdbId})...`);
  const details = await getTmdbFullDetails(target.tmdbId, "TV_SERIES");
  if (!details.posterUrl || !details.intro) {
    console.log(`  Skipped: missing poster or intro.`);
    return;
  }

  const existing = await prisma.title.findFirst({
    where: { tmdbId: details.tmdbId, type: "TV_SERIES" },
  });

  const computed = computeFoundersCutFromPlatforms({
    imdbScore: details.imdbScore ?? existing?.imdbScore,
    rottenTomatoesScore: details.rottenTomatoesScore ?? existing?.rottenTomatoesScore,
    metacriticScore: details.metacriticScore ?? existing?.metacriticScore,
    letterboxdScore: details.letterboxdScore ?? existing?.letterboxdScore,
    traktScore: details.traktScore ?? existing?.traktScore,
    ignScore: existing?.ignScore,
    indianExpressScore: existing?.indianExpressScore,
    toiScore: existing?.toiScore,
    bollywoodHungamaScore: existing?.bollywoodHungamaScore,
    moctaleScore: existing?.moctaleScore,
  });

  const score =
    existing?.isPersonalReview
      ? existing.foundersCutScore
      : computed
        ? computed.snappedScore
        : details.tmdbVoteAverage > 0
          ? snapToSteppedScale(details.tmdbVoteAverage / 2)
          : 3.3;

  const effectiveRelease = computeEffectiveReleaseDate(details.releaseDate, details.seasons);
  const effectiveYear = effectiveRelease
    ? effectiveRelease.getUTCFullYear()
    : details.releaseYear;

  // Calibrate seasons (preserving any personal season reviews/scores)
  let calibratedSeasons = calibrateSeasonsForSeries({
    incomingSeasons: details.seasons,
    existingSeasons: existing?.seasons,
    seriesFoundersCutScore: score,
    seriesTmdbVoteAverage: details.tmdbVoteAverage > 0 ? details.tmdbVoteAverage : null,
    isSeriesUpcoming: false,
  });

  // Main review if missing & not personal
  let mainReview = existing?.foundersCutReview ?? null;
  if (!existing?.isPersonalReview && !mainReview?.trim() && isGeminiConfigured()) {
    try {
      const gen = await generateCineMontageReview({
        title: details.title,
        type: "TV_SERIES",
        releaseYear: effectiveYear,
        language: details.language,
        runtime: details.runtime,
        genres: details.genres,
        castMembers: details.castMembers,
        intro: details.intro,
        foundersCutScore: score,
        tmdbId: details.tmdbId,
        watchProviderNames: details.watchProviders.map((p) => p.name),
      });
      mainReview = gen.review;
      console.log(`  ✓ Generated main Founder's Cut review (${score}/5)`);
    } catch (err) {
      console.warn(`  ! Main review error:`, err instanceof Error ? err.message : err);
    }
  }

  // Per-season reviews for all aired seasons missing reviews
  const airedMissing = calibratedSeasons.filter(
    (s) => !isSeasonUpcoming(s.airDate) && !s.isPersonalReview && !s.review?.trim()
  );
  if (airedMissing.length > 0 && isGeminiConfigured()) {
    try {
      const sRes = await generateSeasonReviewsWithGemini({
        title: details.title,
        releaseYear: details.releaseYear,
        language: details.language,
        genres: details.genres,
        castMembers: details.castMembers,
        networkOrStudio: details.networkOrStudio,
        intro: details.intro,
        seriesFoundersCutScore: score,
        tmdbId: details.tmdbId,
        seasons: airedMissing.map((s) => ({
          seasonNumber: s.seasonNumber,
          name: s.name,
          episodeCount: s.episodeCount,
          airDate: s.airDate,
          overview: s.overview ?? null,
          score: s.score ?? null,
        })),
      });
      calibratedSeasons = calibratedSeasons.map((s) =>
        sRes.reviewsBySeason[s.seasonNumber]
          ? { ...s, review: sRes.reviewsBySeason[s.seasonNumber] }
          : s
      );
      console.log(
        `  ✓ Generated ${Object.keys(sRes.reviewsBySeason).length} season reviews (${airedMissing.map((s) => `S${s.seasonNumber}`).join(", ")})`
      );
    } catch (err) {
      console.warn(`  ! Season review error:`, err instanceof Error ? err.message : err);
    }
  }

  if (existing) {
    await prisma.title.update({
      where: { id: existing.id },
      data: {
        isUpcoming: false,
        releaseDate: effectiveRelease ?? existing.releaseDate,
        runtime: details.runtime ?? existing.runtime,
        status: details.status ?? existing.status,
        tagline: details.tagline ?? existing.tagline,
        certification: details.certification ?? existing.certification,
        directorOrCreator: details.directorOrCreator ?? existing.directorOrCreator,
        networkOrStudio: details.networkOrStudio ?? existing.networkOrStudio,
        digitalReleaseDate: details.digitalReleaseDate
          ? new Date(`${details.digitalReleaseDate}T00:00:00Z`)
          : existing.digitalReleaseDate,
        seasons: calibratedSeasons as unknown as object,
        castDetails: details.castDetails.length > 0 ? (details.castDetails as unknown as object) : undefined,
        watchProviders: details.watchProviders.length > 0 ? (details.watchProviders as unknown as object) : undefined,
        imdbScore: details.imdbScore ?? existing.imdbScore,
        rottenTomatoesScore: details.rottenTomatoesScore ?? existing.rottenTomatoesScore,
        metacriticScore: details.metacriticScore ?? existing.metacriticScore,
        letterboxdScore: details.letterboxdScore ?? existing.letterboxdScore,
        traktScore: details.traktScore ?? existing.traktScore,
        foundersCutScore: score,
        ...(mainReview ? { foundersCutReview: mainReview } : {}),
      },
    });
    console.log(
      `  ✓ Updated existing "${details.title}" (slug=${existing.slug}, score=${score}/5, releaseDate=${effectiveRelease?.toISOString().slice(0, 10)}, seasons=${calibratedSeasons.length})`
    );
  } else {
    const slug = await generateUniqueSlug(details.title, effectiveYear);
    await prisma.title.create({
      data: {
        slug,
        tmdbId: details.tmdbId,
        imdbId: details.imdbId,
        title: details.title,
        type: "TV_SERIES",
        releaseYear: details.releaseYear,
        releaseDate: effectiveRelease,
        runtime: details.runtime,
        status: details.status,
        language: details.language,
        tagline: details.tagline,
        certification: details.certification,
        directorOrCreator: details.directorOrCreator,
        networkOrStudio: details.networkOrStudio,
        digitalReleaseDate: details.digitalReleaseDate
          ? new Date(`${details.digitalReleaseDate}T00:00:00Z`)
          : null,
        seasons: calibratedSeasons.length > 0 ? (calibratedSeasons as unknown as object) : undefined,
        genres: details.genres,
        castMembers: details.castMembers,
        castDetails: details.castDetails as unknown as object,
        intro: details.intro,
        posterUrl: details.posterUrl,
        backdropUrl: details.backdropUrl,
        trailerKey: details.trailerKey,
        watchProviders: details.watchProviders as unknown as object,
        isFeatured: false,
        isUpcoming: false,
        isPersonalReview: false,
        foundersCutScore: score,
        foundersCutReview: mainReview,
        imdbScore: details.imdbScore,
        rottenTomatoesScore: details.rottenTomatoesScore,
        metacriticScore: details.metacriticScore,
        letterboxdScore: details.letterboxdScore,
        traktScore: details.traktScore,
      },
    });
    console.log(
      `  ✓ Imported NEW "${details.title}" (slug=${slug}, score=${score}/5, releaseDate=${effectiveRelease?.toISOString().slice(0, 10)}, seasons=${calibratedSeasons.length})`
    );
  }
}

async function pullMissingUpcomingBollywoodSeries() {
  console.log("\n→ Checking Upcoming Bollywood TV Series (next 6 months)...");
  const discovery = await discoverTmdbUpcoming({
    type: "TV_SERIES",
    industry: "BOLLYWOOD",
    monthsAhead: 6,
    page: 1,
  });

  const todayIso = new Date().toISOString().slice(0, 10);
  let added = 0;

  for (const candidate of discovery.results) {
    if (added >= 8) break;
    const exists = await prisma.title.findFirst({
      where: { tmdbId: candidate.id, type: "TV_SERIES" },
      select: { id: true, title: true },
    });
    if (exists) continue;

    const details = await getTmdbFullDetails(candidate.id, "TV_SERIES", {
      skipOmdb: true,
    });
    if (!details.posterUrl || !details.intro) continue;
    if (!details.releaseDate || details.releaseDate <= todayIso) continue;
    if (details.imdbId) {
      const taken = await prisma.title.findUnique({
        where: { imdbId: details.imdbId },
        select: { id: true },
      });
      if (taken) continue;
    }

    const slug = await generateUniqueSlug(details.title, details.releaseYear);
    const seasons = calibrateSeasonsForSeries({
      incomingSeasons: details.seasons,
      seriesFoundersCutScore: 0,
      isSeriesUpcoming: true,
    });

    await prisma.title.create({
      data: {
        slug,
        tmdbId: details.tmdbId,
        imdbId: details.imdbId,
        title: details.title,
        type: "TV_SERIES",
        releaseYear: details.releaseYear,
        releaseDate: new Date(`${details.releaseDate}T00:00:00Z`),
        runtime: details.runtime,
        status: details.status ?? "Upcoming",
        language: details.language,
        tagline: details.tagline,
        certification: details.certification,
        directorOrCreator: details.directorOrCreator,
        networkOrStudio: details.networkOrStudio,
        seasons: seasons.length > 0 ? (seasons as unknown as object) : undefined,
        genres: details.genres,
        castMembers: details.castMembers,
        castDetails: details.castDetails as unknown as object,
        intro: details.intro,
        posterUrl: details.posterUrl,
        backdropUrl: details.backdropUrl,
        trailerKey: details.trailerKey,
        watchProviders: details.watchProviders as unknown as object,
        isFeatured: false,
        isUpcoming: true,
        isPersonalReview: false,
        foundersCutScore: 0,
      },
    });
    added += 1;
    console.log(`  ✓ Added Upcoming Bollywood Series: "${details.title}" (${details.releaseDate})`);
  }

  console.log(`  Done: +${added} new upcoming Bollywood TV series added.`);
}

async function main() {
  for (const t of TARGET_DEC_2026_SERIES) {
    await processReleasedSeries(t);
  }
  await pullMissingUpcomingBollywoodSeries();
}

main()
  .catch((err) => {
    console.error("Catch-up failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
