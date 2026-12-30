import fs from "fs";
import path from "path";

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
import { calibrateSeasonsForSeries } from "../src/lib/seasons";
import { slugifyTitle } from "../src/lib/slug";
import { recalculateTitleScores } from "../src/lib/recalculateScores";

/**
 * Resolves rated PendingCriticImport rows for Don Shanahan under free-tier limits:
 *  1. Matches existing DB titles FIRST (0 TMDB / 0 MDBList / 0 Gemini calls!)
 *  2. For missing titles, searches TMDB with strict title + release-year matching
 *  3. Fetches TMDB + MDBList metadata & computes calibrated Founder's Cut score (0 Gemini calls!)
 *  4. Attaches Don's rating & marks pending rows ATTACHED (never stores csv-import:// as externalReviewUrl)
 */

const TODAY_GMT_ISO = new Date().toISOString().slice(0, 10);
const MAX_NEW_TITLES = Number(process.argv[2] || "400");
const DRY_RUN = process.argv.includes("--dry-run");

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeTitle(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/['’‘`´"*]/g, "")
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
  if (na.replace(/\s+/g, "") === nb.replace(/\s+/g, "")) return true;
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

async function main() {
  const don = await prisma.user.findUnique({
    where: { email: "everymoviehasalesson@gmail.com" },
    select: { id: true, name: true, isCritic: true },
  });
  if (!don || !don.isCritic) {
    throw new Error("Don Shanahan Approved Critic account not found.");
  }

  const beforeReviews = await prisma.roomReview.count({ where: { userId: don.id } });
  const beforeTitles = await prisma.title.count();

  const pendingRows = await prisma.pendingCriticImport.findMany({
    where: { userId: don.id, status: "PENDING" },
    orderBy: [{ releaseYear: "desc" }, { createdAt: "desc" }],
  });

  const ratedRows = pendingRows.filter(
    (r) => r.score !== null && isValidSteppedScore(r.score)
  );

  // Preload all existing DB titles once so matching existing titles uses ZERO API calls
  const existingTitles = await prisma.title.findMany({
    select: {
      id: true,
      title: true,
      type: true,
      releaseYear: true,
      tmdbId: true,
      imdbId: true,
    },
  });

  console.log(
    `\n=== Don Shanahan Pending Queue Resolver (cap=${MAX_NEW_TITLES}, dryRun=${DRY_RUN}, todayGMT=${TODAY_GMT_ISO}) ===`
  );
  console.log(`Starting -> DB titles: ${beforeTitles} | Don live reviews: ${beforeReviews}`);
  console.log(`Pending rows total: ${pendingRows.length} | Rated pending rows: ${ratedRows.length}\n`);

  let newTitlesCreated = 0;
  let newUpcomingCreated = 0;
  let matchedExisting = 0;
  let reviewsCreated = 0;
  let duplicateReviewRowsResolved = 0;
  let skippedNoMatch = 0;
  let skippedNoScoreOrMedia = 0;
  let tmdbCalls = 0;
  let mdblistCalls = 0;
  const touchedTitleIds = new Set<string>();
  const skippedList: string[] = [];

  for (const row of ratedRows) {
    const cleanTitle = (row.extractedTitle || row.rawTitle || "").trim();
    if (!cleanTitle) {
      skippedNoMatch += 1;
      continue;
    }

    const targetYear = row.releaseYear;
    const isCsv = row.sourceUrl.startsWith("csv-import://");
    const preferredType: MediaType =
      row.mediaType === "TV_SERIES" ? "TV_SERIES" : "MOVIE";

    // Step 1: Match existing DB title first (0 external API calls)
    const dbHits = existingTitles.filter((t) => {
      if (!titlesMatchClosely(t.title, cleanTitle)) return false;
      if (targetYear && Math.abs(t.releaseYear - targetYear) > 1) return false;
      return true;
    });

    let titleRow: {
      id: string;
      title: string;
      type: string;
      releaseYear: number;
    } | null = null;

    if (dbHits.length > 0) {
      dbHits.sort((a, b) => {
        const typeA = a.type === preferredType ? 0 : 1;
        const typeB = b.type === preferredType ? 0 : 1;
        if (typeA !== typeB) return typeA - typeB;
        const da = targetYear ? Math.abs(a.releaseYear - targetYear) : 0;
        const db = targetYear ? Math.abs(b.releaseYear - targetYear) : 0;
        return da - db;
      });
      titleRow = dbHits[0];
      matchedExisting += 1;
      console.log(`  = [EXISTING DB | Don:${row.score}] ${titleRow.title} (${titleRow.releaseYear})`);
    } else {
      if (newTitlesCreated + newUpcomingCreated >= MAX_NEW_TITLES) {
        console.log(`\nReached safe cap of ${MAX_NEW_TITLES} new titles. Stopping cleanly.`);
        break;
      }

      try {
        // Search preferred media type first (Letterboxd CSV is overwhelmingly MOVIE)
        let searchResults = await searchTmdb(cleanTitle, preferredType);
        tmdbCalls += 1;
        await delay(80);

        const matchCandidates = (list: typeof searchResults, maxYearDiff: number) =>
          list.filter((r) => {
            if (!r.posterUrl) return false;
            if (!titlesMatchClosely(r.title, cleanTitle)) return false;
            if (targetYear && r.releaseYear && Math.abs(r.releaseYear - targetYear) > maxYearDiff) {
              return false;
            }
            return true;
          });

        let exactHits = matchCandidates(searchResults, 1);
        if (exactHits.length === 0) {
          exactHits = matchCandidates(searchResults, 2);
        }

        // Fallback to alternate media type only if nothing matched
        if (exactHits.length === 0) {
          const altType: MediaType = preferredType === "MOVIE" ? "TV_SERIES" : "MOVIE";
          const altResults = await searchTmdb(cleanTitle, altType);
          tmdbCalls += 1;
          await delay(80);
          exactHits = matchCandidates(altResults, 1);
        }

        if (exactHits.length === 0) {
          skippedNoMatch += 1;
          skippedList.push(`${cleanTitle} (${targetYear ?? "?"})`);
          console.log(`  ? [NO TMDB MATCH] "${cleanTitle}" (${targetYear ?? "?"})`);
          continue;
        }

        const best = [...exactHits].sort((a, b) => {
          const da = targetYear && a.releaseYear ? Math.abs(a.releaseYear - targetYear) : 5;
          const db = targetYear && b.releaseYear ? Math.abs(b.releaseYear - targetYear) : 5;
          return da - db;
        })[0];

        // Check DB by tmdbId + type before calling getTmdbFullDetails
        const byTmdb = existingTitles.find(
          (t) => t.tmdbId === best.tmdbId && t.type === best.type
        );
        if (byTmdb) {
          titleRow = byTmdb;
          matchedExisting += 1;
          console.log(`  = [EXISTING TMDB | Don:${row.score}] ${titleRow.title} (${titleRow.releaseYear})`);
        } else if (DRY_RUN) {
          newTitlesCreated += 1;
          console.log(`  + [DRY-RUN CREATE | Don:${row.score}] ${best.title} (${best.type}, ${best.releaseYear})`);
          continue;
        } else {
          const details = await getTmdbFullDetails(best.tmdbId, best.type);
          tmdbCalls += 1;
          mdblistCalls += 1;
          await delay(140);

          if (!details.posterUrl || !details.intro || details.intro.trim().length < 15) {
            skippedNoScoreOrMedia += 1;
            skippedList.push(`${details.title} (${details.releaseYear}) — missing poster/intro`);
            continue;
          }

          if (details.imdbId) {
            const byImdb = existingTitles.find((t) => t.imdbId === details.imdbId);
            if (byImdb) {
              titleRow = byImdb;
              matchedExisting += 1;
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

            if (!isUpcoming && resolvedScore === null) {
              skippedNoScoreOrMedia += 1;
              skippedList.push(`${details.title} (${details.releaseYear}) — no platform scores`);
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

            const created = await prisma.title.create({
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
                foundersCutReview: null, // 0 Gemini calls!
                imdbScore: isUpcoming ? null : details.imdbScore,
                rottenTomatoesScore: isUpcoming ? null : details.rottenTomatoesScore,
                metacriticScore: isUpcoming ? null : details.metacriticScore,
                letterboxdScore: isUpcoming ? null : details.letterboxdScore,
                traktScore: isUpcoming ? null : details.traktScore,
              },
              select: { id: true, title: true, type: true, releaseYear: true },
            });

            titleRow = created;
            existingTitles.push({
              id: created.id,
              title: created.title,
              type: created.type,
              releaseYear: created.releaseYear,
              tmdbId: details.tmdbId,
              imdbId: details.imdbId,
            });

            if (isUpcoming) {
              newUpcomingCreated += 1;
              console.log(`  + [COMING SOON | Don:${row.score}] ${created.title} (${relIso ?? "TBA"})`);
            } else {
              newTitlesCreated += 1;
              console.log(`  + [NEW FC:${finalScore} | Don:${row.score}] ${created.title} (${created.releaseYear})`);
            }
          }
        }
      } catch (err) {
        skippedNoMatch += 1;
        skippedList.push(`${cleanTitle} (${targetYear ?? "?"}) — ${err instanceof Error ? err.message : String(err)}`);
        console.warn(`  ! Error for "${cleanTitle}":`, err instanceof Error ? err.message : err);
        continue;
      }
    }

    if (!titleRow || DRY_RUN) continue;

    // Step 3: Attach Don's review (never overwrite existing review; never save csv-import:// as URL!)
    const existingRev = await prisma.roomReview.findUnique({
      where: {
        titleId_userId_seasonNumber: {
          titleId: titleRow.id,
          userId: don.id,
          seasonNumber: 0,
        },
      },
      select: { id: true },
    });

    if (!existingRev) {
      await prisma.roomReview.create({
        data: {
          titleId: titleRow.id,
          userId: don.id,
          seasonNumber: 0,
          score: row.score!,
          comment: row.excerpt ? row.excerpt.slice(0, 10000) : null,
          externalReviewUrl: isCsv ? null : row.sourceUrl,
        },
      });
      reviewsCreated += 1;
      touchedTitleIds.add(titleRow.id);
    } else {
      duplicateReviewRowsResolved += 1;
    }

    await prisma.pendingCriticImport.update({
      where: { id: row.id },
      data: { status: "ATTACHED" },
    });
  }

  if (!DRY_RUN) {
    for (const tid of touchedTitleIds) {
      await recalculateTitleScores(tid);
    }
  }

  const afterReviews = await prisma.roomReview.count({ where: { userId: don.id } });
  const afterTitles = await prisma.title.count();
  const remainingPending = await prisma.pendingCriticImport.count({
    where: { userId: don.id, status: "PENDING" },
  });

  console.log(
    `\n=== DON SHANAHAN PENDING QUEUE SUMMARY ===\n` +
      `  = Matched existing DB titles: ${matchedExisting}\n` +
      `  + New live titles created:    ${newTitlesCreated}\n` +
      `  + New upcoming titles added:  ${newUpcomingCreated}\n` +
      `  ★ New Don Shanahan reviews:   ${reviewsCreated}\n` +
      `  ✓ Duplicate pending resolved: ${duplicateReviewRowsResolved}\n` +
      `  · Skipped (no TMDB match):    ${skippedNoMatch}\n` +
      `  · Skipped (no score/media):   ${skippedNoScoreOrMedia}\n` +
      `  API usage -> TMDB calls: ~${tmdbCalls} | MDBList calls: ~${mdblistCalls} | Gemini calls: 0\n` +
      `  Totals -> DB Titles: ${beforeTitles} -> ${afterTitles} | Don live reviews: ${beforeReviews} -> ${afterReviews}\n` +
      `  Pending remaining for Don: ${remainingPending}\n`
  );

  if (skippedList.length > 0) {
    console.log("Skipped items:");
    for (const s of skippedList) console.log("  -", s);
  }

  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
