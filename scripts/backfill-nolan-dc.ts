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
  GeminiRateLimitError,
  isGeminiConfigured,
  type ReviewGenerationInput,
} from "../src/lib/aiReview";
import { slugifyTitle } from "../src/lib/slug";

/**
 * Complete Christopher Nolan + DCEU + DCU (+ Modern DC Elseworlds) Catalog Backfill
 * - Idempotent: never duplicates existing titles and never overwrites existing or personal reviews
 * - All TMDB IDs verified against live TMDB API prior to execution
 * - Respects free-tier TMDB, MDBList, and Gemini limits (with 503 transient retry + 4.5s RPM pacing)
 */

const TODAY_ISO = new Date().toISOString().slice(0, 10);

interface SeedMovie {
  tmdbId: number;
  label: string;
}

const NOLAN_AND_DC_MOVIES: SeedMovie[] = [
  // Christopher Nolan — Complete Filmography (13 features)
  { tmdbId: 11660, label: "Following (1999)" },
  { tmdbId: 77, label: "Memento (2000)" },
  { tmdbId: 320, label: "Insomnia (2002)" },
  { tmdbId: 272, label: "Batman Begins (2005)" },
  { tmdbId: 1124, label: "The Prestige (2006)" },
  { tmdbId: 155, label: "The Dark Knight (2008)" },
  { tmdbId: 27205, label: "Inception (2010)" },
  { tmdbId: 49026, label: "The Dark Knight Rises (2012)" },
  { tmdbId: 157336, label: "Interstellar (2014)" },
  { tmdbId: 374720, label: "Dunkirk (2017)" },
  { tmdbId: 577922, label: "Tenet (2020)" },
  { tmdbId: 872585, label: "Oppenheimer (2023)" },
  { tmdbId: 1368337, label: "The Odyssey (2026)" },

  // DCEU — Complete Filmography (16 features)
  { tmdbId: 49521, label: "Man of Steel (2013)" },
  { tmdbId: 209112, label: "Batman v Superman: Dawn of Justice (2016)" },
  { tmdbId: 297761, label: "Suicide Squad (2016)" },
  { tmdbId: 297762, label: "Wonder Woman (2017)" },
  { tmdbId: 141052, label: "Justice League (2017)" },
  { tmdbId: 297802, label: "Aquaman (2018)" },
  { tmdbId: 287947, label: "Shazam! (2019)" },
  { tmdbId: 495764, label: "Birds of Prey (2020)" },
  { tmdbId: 464052, label: "Wonder Woman 1984 (2020)" },
  { tmdbId: 791373, label: "Zack Snyder's Justice League (2021)" },
  { tmdbId: 436969, label: "The Suicide Squad (2021)" },
  { tmdbId: 436270, label: "Black Adam (2022)" },
  { tmdbId: 594767, label: "Shazam! Fury of the Gods (2023)" },
  { tmdbId: 298618, label: "The Flash (2023)" },
  { tmdbId: 565770, label: "Blue Beetle (2023)" },
  { tmdbId: 572802, label: "Aquaman and the Lost Kingdom (2023)" },

  // James Gunn's DCU (4 features)
  { tmdbId: 1061474, label: "Superman (2025)" },
  { tmdbId: 1081003, label: "Supergirl (2026)" },
  { tmdbId: 1400940, label: "Clayface (2026)" },
  { tmdbId: 1523140, label: "Man of Tomorrow (2027)" },

  // Modern DC Elseworlds (The Batman & Joker)
  { tmdbId: 475557, label: "Joker (2019)" },
  { tmdbId: 414906, label: "The Batman (2022)" },
  { tmdbId: 889737, label: "Joker: Folie à Deux (2024)" },
  { tmdbId: 806704, label: "The Batman: Part II (2028)" },
];

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateReviewWithRetry(input: ReviewGenerationInput): Promise<string> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await generateCineMontageReview(input);
      return res.review;
    } catch (err) {
      if (err instanceof GeminiRateLimitError) throw err;
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (attempt < 3 && (msg.includes("503") || msg.includes("500") || msg.includes("timeout"))) {
        await delay(attempt * 3000);
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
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
  const GEMINI_DELAY_MS = 4500; // ~13 RPM max — safely inside Gemini Free Tier
  let geminiUsed = 0;
  let geminiRateLimited = false;
  let importedLive = 0;
  let importedUpcoming = 0;
  let existingReviewsFilled = 0;
  let skippedAlreadyComplete = 0;
  let failed = 0;

  console.log(`\n=== Christopher Nolan + DCEU + DCU Backfill (${NOLAN_AND_DC_MOVIES.length} movies, today=${TODAY_ISO}) ===`);
  console.log(`Gemini configured: ${isGeminiConfigured()}\n`);

  for (const entry of NOLAN_AND_DC_MOVIES) {
    try {
      const existing = await prisma.title.findFirst({
        where: { tmdbId: entry.tmdbId, type: "MOVIE" },
      });

      if (existing) {
        const needsReview =
          !existing.isUpcoming &&
          !existing.isPersonalReview &&
          existing.foundersCutScore > 0 &&
          (!existing.foundersCutReview || existing.foundersCutReview.trim().length < 60);

        if (!needsReview) {
          skippedAlreadyComplete += 1;
          console.log(`  = [ALREADY COMPLETE] ${existing.title} (${existing.releaseYear}) — ${existing.foundersCutScore}/5`);
          continue;
        }

        if (!isGeminiConfigured() || geminiRateLimited) {
          console.log(`  ~ [EXISTING NEEDS REVIEW, GEMINI PAUSED] ${existing.title}`);
          continue;
        }

        try {
          const providers = Array.isArray(existing.watchProviders)
            ? (existing.watchProviders as Array<{ name?: string }>)
                .map((p) => p.name ?? "")
                .filter(Boolean)
            : [];
          const review = await generateReviewWithRetry({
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
          await prisma.title.update({
            where: { id: existing.id },
            data: { foundersCutReview: review },
          });
          geminiUsed += 1;
          existingReviewsFilled += 1;
          console.log(`  * [BACKFILLED REVIEW] ${existing.title} (${existing.releaseYear}) — ${existing.foundersCutScore}/5`);
          await delay(GEMINI_DELAY_MS);
        } catch (err) {
          if (err instanceof GeminiRateLimitError) {
            geminiRateLimited = true;
            console.warn(`  ! Gemini 429 rate limit reached on ${existing.title}. Continuing metadata-only.`);
          } else {
            console.warn(`  ! Review failed for existing ${existing.title}:`, err instanceof Error ? err.message : err);
          }
        }
        continue;
      }

      const details = await getTmdbFullDetails(entry.tmdbId, "MOVIE");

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
          mainReview = await generateReviewWithRetry({
            title: details.title,
            type: "MOVIE",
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

      const slug = await generateUniqueSlug(details.title, details.releaseYear);
      await prisma.title.create({
        data: {
          slug,
          tmdbId: details.tmdbId,
          imdbId: details.imdbId,
          title: details.title,
          type: "MOVIE",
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
          budget: details.budget !== null ? BigInt(details.budget) : null,
          revenue: details.revenue !== null ? BigInt(details.revenue) : null,
          genres: details.genres,
          castMembers: details.castMembers,
          castDetails:
            details.castDetails.length > 0
              ? (details.castDetails as unknown as object)
              : undefined,
          intro: details.intro || `${details.title} (${details.releaseYear}).`,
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
        console.log(`  + [COMING SOON] ${details.title} (${relIso ?? "TBA"})`);
      } else {
        importedLive += 1;
        console.log(
          `  + [LIVE ${finalScore}/5] ${details.title} (${relIso}) ${mainReview ? "✨ review" : "(review pending)"}`
        );
      }
      await delay(200);
    } catch (err) {
      failed += 1;
      console.error(`  ! FAILED ${entry.label} (${entry.tmdbId}):`, err instanceof Error ? err.message : err);
    }
  }

  console.log(
    `\n=== NOLAN + DCEU + DCU BACKFILL COMPLETE ===\n` +
      `  + New live movies:          ${importedLive}\n` +
      `  + New upcoming movies:      ${importedUpcoming}\n` +
      `  * Existing reviews filled:  ${existingReviewsFilled}\n` +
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
