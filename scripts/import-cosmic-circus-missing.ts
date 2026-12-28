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
import { getTmdbFullDetails, searchTmdb } from "../src/lib/tmdb";
import {
  computeFoundersCutFromPlatforms,
  isValidSteppedScore,
  snapToSteppedScale,
  type MediaType,
} from "../src/lib/scoring";
import { calibrateSeasonsForSeries, parseStoredSeasons } from "../src/lib/seasons";
import { slugifyTitle } from "../src/lib/slug";
import { recalculateTitleScores } from "../src/lib/recalculateScores";
import {
  normalizeCanonicalArticleUrl,
  scanCriticWebsiteFeed,
} from "../src/lib/criticImporter";

/**
 * Imports missing Movies & TV Series reviewed by The Cosmic Circus (Founding Critic #2)
 * using TMDB + MDBList metadata & calibrated Founder's Cut score (NO AI written review — 0 Gemini calls!)
 * and attaches Cosmic Circus's verified critic score, 2–3 line excerpt & outbound link.
 *
 * - Strictly respects GMT release-date lock (future titles stay isUpcoming = true, score = 0)
 * - Strictly skips non-movies/non-TV (books, comics, games, etc.) via high-confidence TMDB title match
 * - Safe daily cap (default 150 new titles) to stay well within MDBList 1,000/day free limit
 * - Idempotent: never duplicates existing titles or overwrites existing critic reviews
 */

const TODAY_GMT_ISO = new Date().toISOString().slice(0, 10);
const MAX_NEW_TITLES = Number(process.argv[2] || "150");

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeTitle(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/['’`´*]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripArticle(norm: string): string {
  return norm.replace(/^(the|a|an)\s+/, "").trim();
}

function titlesMatchClosely(a: string, b: string): boolean {
  const na = normalizeTitle(a);
  const nb = normalizeTitle(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const sa = stripArticle(na);
  const sb = stripArticle(nb);
  return sa.length >= 3 && sa === sb;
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

interface CandidateReview {
  pendingId?: string;
  sourceUrl: string;
  extractedTitle: string;
  mediaType: MediaType | null;
  seasonNumber: number;
  releaseYearHint: number | null;
  publishedYear: number | null;
  score: number;
  excerpt: string | null;
}

async function main() {
  const liz = await prisma.user.findUnique({
    where: { email: "cosmiccirc@gmail.com" },
    select: { id: true, name: true, isCritic: true },
  });
  if (!liz || !liz.isCritic) {
    throw new Error("Cosmic Circus Approved Critic account not found.");
  }

  const beforeReviews = await prisma.roomReview.count({ where: { userId: liz.id } });
  const beforeTitles = await prisma.title.count();

  console.log(`\n=== Cosmic Circus Missing Movies & TV Importer (cap=${MAX_NEW_TITLES}, todayGMT=${TODAY_GMT_ISO}) ===`);
  console.log(`Starting state -> DB titles: ${beforeTitles} | Cosmic Circus live reviews: ${beforeReviews}\n`);

  // Collect candidate reviews: Priority 1 = PendingCriticImport queue, Priority 2 = Archive sweeps
  const candidatesByUrl = new Map<string, CandidateReview>();

  const pendingRows = await prisma.pendingCriticImport.findMany({
    where: { userId: liz.id, status: "PENDING" },
    orderBy: { publishedAt: "desc" },
  });

  for (const row of pendingRows) {
    if (row.score === null || !isValidSteppedScore(row.score)) continue;
    const key = normalizeCanonicalArticleUrl(row.sourceUrl);
    if (!candidatesByUrl.has(key)) {
      candidatesByUrl.set(key, {
        pendingId: row.id,
        sourceUrl: row.sourceUrl,
        extractedTitle: row.extractedTitle,
        mediaType: (row.mediaType as MediaType | null) ?? null,
        seasonNumber: row.seasonNumber,
        releaseYearHint: row.releaseYear,
        publishedYear: row.publishedAt ? row.publishedAt.getUTCFullYear() : null,
        score: row.score,
        excerpt: row.excerpt,
      });
    }
  }

  const archives = [
    "https://thecosmiccircus.com/category/reviews/movie-reviews/",
    "https://thecosmiccircus.com/category/reviews/series-specials-reviews/",
  ];

  for (const url of archives) {
    for (const offset of [0, 300]) {
      try {
        const res = await scanCriticWebsiteFeed({
          userId: liz.id,
          url,
          maxPosts: 300,
          offset,
        });
        for (const u of res.unmatched) {
          if (u.convertedScore === null || !isValidSteppedScore(u.convertedScore)) {
            continue;
          }
          const key = normalizeCanonicalArticleUrl(u.sourceUrl);
          if (!candidatesByUrl.has(key)) {
            candidatesByUrl.set(key, {
              sourceUrl: u.sourceUrl,
              extractedTitle: u.extractedTitle,
              mediaType: u.inferredType,
              seasonNumber: u.seasonNumber,
              releaseYearHint: u.releaseYearHint,
              publishedYear: u.publishedAt
                ? new Date(u.publishedAt).getUTCFullYear()
                : null,
              score: u.convertedScore,
              excerpt: u.excerpt || null,
            });
          }
        }
        if (res.totalAvailableOnSite && res.rangeEnd >= res.totalAvailableOnSite) break;
      } catch (err) {
        console.warn(`Archive scan stop (${url} @ ${offset}):`, err instanceof Error ? err.message : err);
      }
    }
  }

  console.log(`Collected ${candidatesByUrl.size} rated unmatched Cosmic Circus candidates to check against TMDB.\n`);

  let newTitlesCreated = 0;
  let newUpcomingCreated = 0;
  let attachedToExisting = 0;
  let reviewsCreated = 0;
  let skippedNoTmdbMatch = 0;
  let skippedNoScoreOrMedia = 0;
  let pendingAttachedCount = 0;
  const touchedTitleIds = new Set<string>();

  for (const cand of candidatesByUrl.values()) {
    if (newTitlesCreated + newUpcomingCreated >= MAX_NEW_TITLES) {
      console.log(`\nReached safe daily cap of ${MAX_NEW_TITLES} new titles. Stopping cleanly.`);
      break;
    }

    try {
      const searchResults = cand.mediaType
        ? await searchTmdb(cand.extractedTitle, cand.mediaType)
        : [
            ...(await searchTmdb(cand.extractedTitle, "MOVIE")),
            ...(await searchTmdb(cand.extractedTitle, "TV_SERIES")),
          ];
      await delay(80);

      // Require exact/high-confidence normalized title match so comics/books/podcasts NEVER sneak in!
      const exactHits = searchResults.filter((r) => {
        if (!r.posterUrl) return false;
        if (cand.mediaType && r.type !== cand.mediaType) return false;
        return titlesMatchClosely(r.title, cand.extractedTitle);
      });

      if (exactHits.length === 0) {
        skippedNoTmdbMatch += 1;
        continue;
      }

      const targetYear = cand.releaseYearHint ?? cand.publishedYear;
      const best = [...exactHits].sort((a, b) => {
        const diffA = targetYear && a.releaseYear ? Math.abs(a.releaseYear - targetYear) : 5;
        const diffB = targetYear && b.releaseYear ? Math.abs(b.releaseYear - targetYear) : 5;
        return diffA - diffB;
      })[0];

      // Check if title already exists in DB (e.g. slight punctuation/subtitle difference!)
      let titleRow = await prisma.title.findFirst({
        where: { tmdbId: best.tmdbId, type: best.type },
      });

      if (!titleRow) {
        const details = await getTmdbFullDetails(best.tmdbId, best.type);
        await delay(140);

        if (!details.posterUrl || !details.intro || details.intro.trim().length < 20) {
          skippedNoScoreOrMedia += 1;
          continue;
        }

        if (details.imdbId) {
          const byImdb = await prisma.title.findUnique({
            where: { imdbId: details.imdbId },
          });
          if (byImdb) {
            titleRow = byImdb;
          }
        }

        if (!titleRow) {
          const relIso = details.releaseDate;
          const isUpcoming = !relIso || relIso > TODAY_GMT_ISO;

          const computed = computeFoundersCutFromPlatforms({
            imdbScore: details.imdbScore,
            rottenTomatoesScore: details.rottenTomatoesScore,
            metacriticScore: details.metacriticScore,
            ignScore: null,
            letterboxdScore: details.letterboxdScore,
            traktScore: details.traktScore,
          });

          const resolvedScore = isUpcoming
            ? 0
            : computed
              ? computed.snappedScore
              : details.tmdbVoteAverage > 0 && details.tmdbVoteCount >= 5
                ? snapToSteppedScale(details.tmdbVoteAverage / 2)
                : null;

          // If a released title has zero scores anywhere on IMDb/RT/MC/LB/Trakt/TMDB, skip to keep catalog clean
          if (!isUpcoming && resolvedScore === null) {
            skippedNoScoreOrMedia += 1;
            continue;
          }

          const finalScore = resolvedScore ?? 0;

          const calibratedSeasons =
            details.type === "TV_SERIES" && details.seasons.length > 0
              ? calibrateSeasonsForSeries({
                  incomingSeasons: details.seasons,
                  seriesFoundersCutScore: finalScore,
                  seriesFoundersCutReview: null,
                  seriesTmdbVoteAverage: details.tmdbVoteAverage,
                  isSeriesUpcoming: isUpcoming,
                })
              : [];

          const slug = await generateUniqueSlug(details.title, details.releaseYear);
          titleRow = await prisma.title.create({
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
              budget: details.budget !== null ? BigInt(Math.round(details.budget)) : null,
              revenue: details.revenue !== null ? BigInt(Math.round(details.revenue)) : null,
              genres: details.genres,
              castMembers: details.castMembers,
              castDetails:
                details.castDetails.length > 0
                  ? (details.castDetails as unknown as object)
                  : undefined,
              intro: details.intro,
              posterUrl: details.posterUrl,
              backdropUrl: details.backdropUrl,
              trailerKey: details.trailerKey,
              watchProviders:
                details.watchProviders.length > 0
                  ? (details.watchProviders as unknown as object)
                  : undefined,
              isFeatured: false,
              isUpcoming,
              isPersonalReview: false,
              foundersCutScore: finalScore,
              foundersCutReview: null, // Option 2: NO auto AI review — Cosmic Circus is the featured written review!
              imdbScore: isUpcoming ? null : details.imdbScore,
              rottenTomatoesScore: isUpcoming ? null : details.rottenTomatoesScore,
              metacriticScore: isUpcoming ? null : details.metacriticScore,
              letterboxdScore: isUpcoming ? null : details.letterboxdScore,
              traktScore: isUpcoming ? null : details.traktScore,
            },
          });

          if (isUpcoming) {
            newUpcomingCreated += 1;
            console.log(`  + [COMING SOON] ${titleRow.title} (${relIso ?? "TBA"}) + Cosmic Circus ${cand.score}/5`);
          } else {
            newTitlesCreated += 1;
            console.log(`  + [LIVE FC:${finalScore} | CC:${cand.score}] ${titleRow.title} (${titleRow.type}, ${relIso})`);
          }
        } else {
          attachedToExisting += 1;
        }
      } else {
        attachedToExisting += 1;
      }

      // Attach Cosmic Circus's critic review cleanly (never overwriting an existing review)
      const parsedSeasons =
        titleRow.type === "TV_SERIES" ? parseStoredSeasons(titleRow.seasons) : [];
      const effectiveSeason =
        titleRow.type === "TV_SERIES" &&
        parsedSeasons.length > 1 &&
        cand.seasonNumber > 0 &&
        parsedSeasons.some((s) => s.seasonNumber === cand.seasonNumber)
          ? cand.seasonNumber
          : 0;

      const existingRev = await prisma.roomReview.findUnique({
        where: {
          titleId_userId_seasonNumber: {
            titleId: titleRow.id,
            userId: liz.id,
            seasonNumber: effectiveSeason,
          },
        },
        select: { id: true },
      });

      if (!existingRev) {
        await prisma.roomReview.create({
          data: {
            titleId: titleRow.id,
            userId: liz.id,
            seasonNumber: effectiveSeason,
            score: cand.score,
            comment: cand.excerpt ? cand.excerpt.slice(0, 360) : null,
            externalReviewUrl: cand.sourceUrl,
          },
        });
        reviewsCreated += 1;
        touchedTitleIds.add(titleRow.id);
      }

      if (cand.pendingId) {
        await prisma.pendingCriticImport.update({
          where: { id: cand.pendingId },
          data: { status: "ATTACHED" },
        });
        pendingAttachedCount += 1;
      }
    } catch (err) {
      console.warn(`  ! Skip "${cand.extractedTitle}":`, err instanceof Error ? err.message : err);
    }
  }

  for (const tid of touchedTitleIds) {
    await recalculateTitleScores(tid);
  }

  const afterReviews = await prisma.roomReview.count({ where: { userId: liz.id } });
  const afterTitles = await prisma.title.count();
  const remainingPending = await prisma.pendingCriticImport.count({
    where: { userId: liz.id, status: "PENDING" },
  });

  console.log(
    `\n=== COSMIC CIRCUS MISSING TITLES BATCH COMPLETE ===\n` +
      `  + New live titles added:     ${newTitlesCreated}\n` +
      `  + New upcoming titles added: ${newUpcomingCreated}\n` +
      `  * Matched existing titles:   ${attachedToExisting}\n` +
      `  ★ New Cosmic Circus reviews: ${reviewsCreated}\n` +
      `  ✓ Pending queue resolved:    ${pendingAttachedCount} (${remainingPending} still pending)\n` +
      `  · Skipped (no TMDB match):   ${skippedNoTmdbMatch}\n` +
      `  · Skipped (no score/media):  ${skippedNoScoreOrMedia}\n` +
      `  Catalog totals -> Titles: ${beforeTitles} -> ${afterTitles} | Cosmic Circus live reviews: ${beforeReviews} -> ${afterReviews}\n`
  );

  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
