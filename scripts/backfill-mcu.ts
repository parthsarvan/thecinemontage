import fs from "fs";
import path from "path";

// Load .env from project root before importing Prisma/lib modules
function loadEnvFile() {
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvFile();

import { prisma } from "../src/lib/prisma";
import { getTmdbFullDetails } from "../src/lib/tmdb";
import {
  computeFoundersCutFromPlatforms,
  snapToSteppedScale,
  type MediaType,
} from "../src/lib/scoring";
import {
  generateCineMontageReview,
  generateSeasonReviewsWithGemini,
  GeminiRateLimitError,
  isGeminiConfigured,
} from "../src/lib/aiReview";
import {
  calibrateSeasonsForSeries,
  isSeasonUpcoming,
  parseStoredSeasons,
} from "../src/lib/seasons";
import { slugifyTitle } from "../src/lib/slug";

/**
 * Complete MCU Catalog Backfill & Review Generator (Movies Phase 1–6 + Marvel Studios Disney+ Series)
 * - Idempotent: never duplicates existing titles and never overwrites existing or personal reviews
 * - Pulls full TMDB + MDBList metadata & calibrates stepped 0–5 Founder's Cut scores (Path A internal only)
 * - Generates plain-English, 0% plagiarized reviews in our signature What Works / What Doesn't / Final Call format
 * - Also backfills missing reviews (and per-season reviews) for MCU titles already in the DB
 * - Respects free-tier TMDB, MDBList, and Gemini RPM/RPD limits gracefully
 */

const TODAY_ISO = new Date().toISOString().slice(0, 10);

interface McuSeedEntry {
  tmdbId: number;
  type: MediaType;
  label: string;
}

const ALL_MCU_TITLES: McuSeedEntry[] = [
  // Phase 1 Movies
  { tmdbId: 1726, type: "MOVIE", label: "Iron Man (2008)" },
  { tmdbId: 1724, type: "MOVIE", label: "The Incredible Hulk (2008)" },
  { tmdbId: 10138, type: "MOVIE", label: "Iron Man 2 (2010)" },
  { tmdbId: 10195, type: "MOVIE", label: "Thor (2011)" },
  { tmdbId: 1771, type: "MOVIE", label: "Captain America: The First Avenger (2011)" },
  { tmdbId: 24428, type: "MOVIE", label: "The Avengers (2012)" },

  // Phase 2 Movies
  { tmdbId: 68721, type: "MOVIE", label: "Iron Man 3 (2013)" },
  { tmdbId: 76338, type: "MOVIE", label: "Thor: The Dark World (2013)" },
  { tmdbId: 100402, type: "MOVIE", label: "Captain America: The Winter Soldier (2014)" },
  { tmdbId: 118340, type: "MOVIE", label: "Guardians of the Galaxy (2014)" },
  { tmdbId: 99861, type: "MOVIE", label: "Avengers: Age of Ultron (2015)" },
  { tmdbId: 102899, type: "MOVIE", label: "Ant-Man (2015)" },

  // Phase 3 Movies
  { tmdbId: 271110, type: "MOVIE", label: "Captain America: Civil War (2016)" },
  { tmdbId: 284052, type: "MOVIE", label: "Doctor Strange (2016)" },
  { tmdbId: 283995, type: "MOVIE", label: "Guardians of the Galaxy Vol. 2 (2017)" },
  { tmdbId: 315635, type: "MOVIE", label: "Spider-Man: Homecoming (2017)" },
  { tmdbId: 284053, type: "MOVIE", label: "Thor: Ragnarok (2017)" },
  { tmdbId: 284054, type: "MOVIE", label: "Black Panther (2018)" },
  { tmdbId: 299536, type: "MOVIE", label: "Avengers: Infinity War (2018)" },
  { tmdbId: 363088, type: "MOVIE", label: "Ant-Man and the Wasp (2018)" },
  { tmdbId: 299537, type: "MOVIE", label: "Captain Marvel (2019)" },
  { tmdbId: 299534, type: "MOVIE", label: "Avengers: Endgame (2019)" },
  { tmdbId: 429617, type: "MOVIE", label: "Spider-Man: Far From Home (2019)" },

  // Phase 4–6 Movies (includes ones already in DB so their null reviews get filled too)
  { tmdbId: 497698, type: "MOVIE", label: "Black Widow (2021)" },
  { tmdbId: 566525, type: "MOVIE", label: "Shang-Chi and the Legend of the Ten Rings (2021)" },
  { tmdbId: 524434, type: "MOVIE", label: "Eternals (2021)" },
  { tmdbId: 634649, type: "MOVIE", label: "Spider-Man: No Way Home (2021)" },
  { tmdbId: 453395, type: "MOVIE", label: "Doctor Strange in the Multiverse of Madness (2022)" },
  { tmdbId: 616037, type: "MOVIE", label: "Thor: Love and Thunder (2022)" },
  { tmdbId: 505642, type: "MOVIE", label: "Black Panther: Wakanda Forever (2022)" },
  { tmdbId: 640146, type: "MOVIE", label: "Ant-Man and the Wasp: Quantumania (2023)" },
  { tmdbId: 447365, type: "MOVIE", label: "Guardians of the Galaxy Vol. 3 (2023)" },
  { tmdbId: 609681, type: "MOVIE", label: "The Marvels (2023)" },
  { tmdbId: 533535, type: "MOVIE", label: "Deadpool & Wolverine (2024)" },
  { tmdbId: 822119, type: "MOVIE", label: "Captain America: Brave New World (2025)" },
  { tmdbId: 986056, type: "MOVIE", label: "Thunderbolts* (2025)" },
  { tmdbId: 617126, type: "MOVIE", label: "The Fantastic 4: First Steps (2025)" },
  { tmdbId: 969681, type: "MOVIE", label: "Spider-Man: Brand New Day (2026)" },
  { tmdbId: 1003596, type: "MOVIE", label: "Avengers: Doomsday (2026)" },
  { tmdbId: 1003598, type: "MOVIE", label: "Avengers: Secret Wars (2027)" },

  // Marvel Studios Disney+ TV Series
  { tmdbId: 85271, type: "TV_SERIES", label: "WandaVision (2021)" },
  { tmdbId: 88396, type: "TV_SERIES", label: "The Falcon and the Winter Soldier (2021)" },
  { tmdbId: 84958, type: "TV_SERIES", label: "Loki (2021)" },
  { tmdbId: 91363, type: "TV_SERIES", label: "What If...? (2021)" },
  { tmdbId: 88329, type: "TV_SERIES", label: "Hawkeye (2021)" },
  { tmdbId: 92749, type: "TV_SERIES", label: "Moon Knight (2022)" },
  { tmdbId: 92782, type: "TV_SERIES", label: "Ms. Marvel (2022)" },
  { tmdbId: 92783, type: "TV_SERIES", label: "She-Hulk: Attorney at Law (2022)" },
  { tmdbId: 114472, type: "TV_SERIES", label: "Secret Invasion (2023)" },
  { tmdbId: 122226, type: "TV_SERIES", label: "Echo (2024)" },
  { tmdbId: 138502, type: "TV_SERIES", label: "X-Men '97 (2024)" },
  { tmdbId: 138501, type: "TV_SERIES", label: "Agatha All Along (2024)" },
  { tmdbId: 138503, type: "TV_SERIES", label: "Your Friendly Neighborhood Spider-Man (2025)" },
  { tmdbId: 202555, type: "TV_SERIES", label: "Daredevil: Born Again (2025)" },
  { tmdbId: 114471, type: "TV_SERIES", label: "Ironheart (2025)" },
  { tmdbId: 198178, type: "TV_SERIES", label: "Wonder Man (2026)" },
  { tmdbId: 213375, type: "TV_SERIES", label: "VisionQuest (2026)" },
];

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

async function main() {
  const GEMINI_DELAY_MS = 4500; // ~13 RPM max — safely under Gemini Free Tier 15 RPM
  let geminiUsed = 0;
  let geminiRateLimited = false;
  let importedLive = 0;
  let importedUpcoming = 0;
  let existingReviewsFilled = 0;
  let seasonReviewsGenerated = 0;
  let skippedAlreadyComplete = 0;
  let failed = 0;

  console.log(`\n=== MCU Complete Catalog Backfill (${ALL_MCU_TITLES.length} total MCU titles, today=${TODAY_ISO}) ===`);
  console.log(`Gemini configured: ${isGeminiConfigured()}\n`);

  for (const entry of ALL_MCU_TITLES) {
    try {
      const existing = await prisma.title.findFirst({
        where: { tmdbId: entry.tmdbId, type: entry.type },
      });

      // CASE 1: Title already exists in DB — only fill missing main review and/or missing aired season reviews!
      if (existing) {
        if (existing.isUpcoming) {
          skippedAlreadyComplete += 1;
          console.log(`  = [SKIP EXISTING UPCOMING] ${existing.title} (${existing.releaseYear})`);
          continue;
        }

        const needsMainReview =
          !existing.isPersonalReview &&
          (!existing.foundersCutReview || existing.foundersCutReview.trim().length < 60) &&
          existing.foundersCutScore > 0;

        let parsedSeasons =
          existing.type === "TV_SERIES" ? parseStoredSeasons(existing.seasons) : [];
        const airedSeasonsNeedingReview = parsedSeasons.filter(
          (s) => !s.isPersonalReview && !isSeasonUpcoming(s.airDate) && !s.review?.trim()
        );

        if (!needsMainReview && airedSeasonsNeedingReview.length === 0) {
          skippedAlreadyComplete += 1;
          console.log(`  = [ALREADY COMPLETE] ${existing.title} (${existing.releaseYear}) — ${existing.foundersCutScore}/5`);
          continue;
        }

        if (!isGeminiConfigured() || geminiRateLimited) {
          console.log(`  ~ [EXISTING NEEDS REVIEW, GEMINI PAUSED] ${existing.title}`);
          continue;
        }

        let updatedMainReview = existing.foundersCutReview;
        let didUpdate = false;

        if (needsMainReview) {
          try {
            const providers = Array.isArray(existing.watchProviders)
              ? (existing.watchProviders as Array<{ name?: string }>)
                  .map((p) => p.name ?? "")
                  .filter(Boolean)
              : [];
            const gen = await generateCineMontageReview({
              title: existing.title,
              type: existing.type as MediaType,
              releaseYear: existing.releaseYear,
              language: existing.language,
              runtime: existing.runtime,
              genres: existing.genres,
              castMembers: existing.castMembers,
              intro: existing.intro,
              foundersCutScore: existing.foundersCutScore,
              tmdbId: existing.tmdbId,
              watchProviderNames: providers,
            });
            updatedMainReview = gen.review;
            didUpdate = true;
            geminiUsed += 1;
            existingReviewsFilled += 1;
            await delay(GEMINI_DELAY_MS);
          } catch (err) {
            if (err instanceof GeminiRateLimitError) {
              geminiRateLimited = true;
              console.warn(`  ! Gemini 429 rate limit reached on ${existing.title}. Continuing metadata-only.`);
            } else {
              console.warn(`  ! Review generation failed for existing ${existing.title}:`, err instanceof Error ? err.message : err);
            }
          }
        }

        if (
          existing.type === "TV_SERIES" &&
          airedSeasonsNeedingReview.length > 0 &&
          !geminiRateLimited
        ) {
          try {
            const sRes = await generateSeasonReviewsWithGemini({
              title: existing.title,
              releaseYear: existing.releaseYear,
              language: existing.language,
              genres: existing.genres,
              castMembers: existing.castMembers,
              networkOrStudio: existing.networkOrStudio,
              intro: existing.intro,
              seriesFoundersCutScore: existing.foundersCutScore,
              tmdbId: existing.tmdbId,
              seasons: airedSeasonsNeedingReview.map((s) => ({
                seasonNumber: s.seasonNumber,
                name: s.name,
                episodeCount: s.episodeCount,
                airDate: s.airDate,
                overview: s.overview ?? null,
                score: s.score ?? null,
              })),
            });
            if (sRes.generatedCount > 0) {
              parsedSeasons = parsedSeasons.map((s) =>
                sRes.reviewsBySeason[s.seasonNumber]
                  ? { ...s, review: sRes.reviewsBySeason[s.seasonNumber] }
                  : s
              );
              didUpdate = true;
              seasonReviewsGenerated += sRes.generatedCount;
            }
            geminiUsed += 1;
            await delay(GEMINI_DELAY_MS);
          } catch (err) {
            if (err instanceof GeminiRateLimitError) {
              geminiRateLimited = true;
              console.warn(`  ! Gemini 429 rate limit reached on ${existing.title} seasons.`);
            } else {
              console.warn(`  ! Season review failed for ${existing.title}:`, err instanceof Error ? err.message : err);
            }
          }
        }

        if (didUpdate) {
          await prisma.title.update({
            where: { id: existing.id },
            data: {
              foundersCutReview: updatedMainReview,
              ...(existing.type === "TV_SERIES" && parsedSeasons.length > 0
                ? { seasons: parsedSeasons as unknown as object }
                : {}),
            },
          });
          console.log(
            `  * [BACKFILLED REVIEW] ${existing.title} (${existing.releaseYear}) — ${existing.foundersCutScore}/5`
          );
        }
        continue;
      }

      // CASE 2: Missing MCU title — fetch full TMDB + MDBList metadata, calibrate score, generate review & insert!
      const details = await getTmdbFullDetails(entry.tmdbId, entry.type);

      if (details.imdbId) {
        const byImdb = await prisma.title.findUnique({
          where: { imdbId: details.imdbId },
          select: { id: true, title: true },
        });
        if (byImdb) {
          skippedAlreadyComplete += 1;
          console.log(`  = [SKIP BY IMDB] ${byImdb.title}`);
          continue;
        }
      }

      const relIso = details.releaseDate;
      const isUpcoming = !relIso || relIso > TODAY_ISO;

      const computed = computeFoundersCutFromPlatforms({
        imdbScore: details.imdbScore,
        rottenTomatoesScore: details.rottenTomatoesScore,
        metacriticScore: details.metacriticScore,
        ignScore: null,
        letterboxdScore: details.letterboxdScore,
        traktScore: details.traktScore,
      });

      const finalScore = isUpcoming
        ? 0
        : computed
          ? computed.snappedScore
          : details.tmdbVoteAverage > 0
            ? snapToSteppedScale(details.tmdbVoteAverage / 2)
            : 3.3;

      let mainReview: string | null = null;
      if (!isUpcoming && finalScore > 0 && isGeminiConfigured() && !geminiRateLimited) {
        try {
          const gen = await generateCineMontageReview({
            title: details.title,
            type: details.type,
            releaseYear: details.releaseYear,
            language: details.language,
            runtime: details.runtime,
            genres: details.genres,
            castMembers: details.castMembers,
            intro: details.intro,
            foundersCutScore: finalScore,
            tmdbId: details.tmdbId,
            watchProviderNames: details.watchProviders.map((p) => p.name),
          });
          mainReview = gen.review;
          geminiUsed += 1;
          await delay(GEMINI_DELAY_MS);
        } catch (err) {
          if (err instanceof GeminiRateLimitError) {
            geminiRateLimited = true;
            console.warn(`  ! Gemini 429 rate limit reached on ${details.title}. Continuing metadata-only.`);
          } else {
            console.warn(`  ! Review skipped for ${details.title}:`, err instanceof Error ? err.message : err);
          }
        }
      }

      let calibratedSeasons =
        details.type === "TV_SERIES" && details.seasons.length > 0
          ? calibrateSeasonsForSeries({
              incomingSeasons: details.seasons,
              seriesFoundersCutScore: finalScore,
              seriesFoundersCutReview: mainReview,
              seriesTmdbVoteAverage: details.tmdbVoteAverage,
              isSeriesUpcoming: isUpcoming,
            })
          : [];

      if (
        !isUpcoming &&
        details.type === "TV_SERIES" &&
        calibratedSeasons.length > 0 &&
        isGeminiConfigured() &&
        !geminiRateLimited
      ) {
        const airedNeeding = calibratedSeasons.filter(
          (s) => !isSeasonUpcoming(s.airDate) && !s.review?.trim()
        );
        if (airedNeeding.length > 0) {
          try {
            const sRes = await generateSeasonReviewsWithGemini({
              title: details.title,
              releaseYear: details.releaseYear,
              language: details.language,
              genres: details.genres,
              castMembers: details.castMembers,
              networkOrStudio: details.networkOrStudio,
              intro: details.intro,
              seriesFoundersCutScore: finalScore,
              tmdbId: details.tmdbId,
              seasons: airedNeeding.map((s) => ({
                seasonNumber: s.seasonNumber,
                name: s.name,
                episodeCount: s.episodeCount,
                airDate: s.airDate,
                overview: s.overview ?? null,
                score: s.score ?? null,
              })),
            });
            geminiUsed += 1;
            seasonReviewsGenerated += sRes.generatedCount;
            calibratedSeasons = calibratedSeasons.map((s) =>
              sRes.reviewsBySeason[s.seasonNumber]
                ? { ...s, review: sRes.reviewsBySeason[s.seasonNumber] }
                : s
            );
            await delay(GEMINI_DELAY_MS);
          } catch (err) {
            if (err instanceof GeminiRateLimitError) {
              geminiRateLimited = true;
              console.warn(`  ! Gemini 429 rate limit reached on ${details.title} seasons.`);
            } else {
              console.warn(`  ! Season review failed for ${details.title}:`, err instanceof Error ? err.message : err);
            }
          }
        }
      }

      const slug = await generateUniqueSlug(details.title, details.releaseYear);
      await prisma.title.create({
        data: {
          slug,
          tmdbId: details.tmdbId,
          imdbId: details.imdbId,
          title: details.title,
          type: details.type,
          releaseYear: details.releaseYear,
          releaseDate: relIso ? new Date(`${relIso}T00:00:00Z`) : null,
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
          seasons:
            calibratedSeasons.length > 0
              ? (calibratedSeasons as unknown as object)
              : undefined,
          budget: details.budget !== null ? BigInt(details.budget) : null,
          revenue: details.revenue !== null ? BigInt(details.revenue) : null,
          genres: details.genres,
          castMembers: details.castMembers,
          castDetails:
            details.castDetails.length > 0
              ? (details.castDetails as unknown as object)
              : undefined,
          intro: details.intro || `${details.title} (${details.releaseYear}) — Marvel Studios.`,
          posterUrl: details.posterUrl ?? "",
          backdropUrl: details.backdropUrl,
          trailerKey: details.trailerKey,
          watchProviders:
            details.watchProviders.length > 0
              ? (details.watchProviders as unknown as object)
              : undefined,
          isFeatured: false,
          isUpcoming,
          foundersCutScore: finalScore,
          foundersCutReview: mainReview,
          imdbScore: details.imdbScore,
          rottenTomatoesScore: details.rottenTomatoesScore,
          metacriticScore: details.metacriticScore,
          ignScore: null,
          letterboxdScore: details.letterboxdScore,
          traktScore: details.traktScore,
        },
      });

      if (isUpcoming) {
        importedUpcoming += 1;
        console.log(`  + [COMING SOON] ${details.title} (${details.type}, ${relIso ?? "TBA"})`);
      } else {
        importedLive += 1;
        console.log(
          `  + [LIVE ${finalScore}/5] ${details.title} (${details.type}, ${relIso}) ${mainReview ? "✨ review" : "(review pending)"}`
        );
      }
      await delay(200);
    } catch (err) {
      failed += 1;
      console.error(`  ! FAILED ${entry.label} (${entry.type}:${entry.tmdbId}):`, err instanceof Error ? err.message : err);
    }
  }

  console.log(
    `\n=== MCU BACKFILL COMPLETE ===\n` +
      `  + New live MCU titles:      ${importedLive}\n` +
      `  + New upcoming MCU titles:  ${importedUpcoming}\n` +
      `  * Existing reviews filled:  ${existingReviewsFilled}\n` +
      `  * Season reviews generated: ${seasonReviewsGenerated}\n` +
      `  = Already complete/skipped: ${skippedAlreadyComplete}\n` +
      `  ! Failures:                 ${failed}\n` +
      `  Gemini calls used:          ${geminiUsed}${geminiRateLimited ? " (rate limit hit)" : ""}\n`
  );

  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
