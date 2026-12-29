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
import { calibrateSeasonsForSeries, parseStoredSeasons } from "../src/lib/seasons";
import { slugifyTitle } from "../src/lib/slug";
import { recalculateTitleScores } from "../src/lib/recalculateScores";

/**
 * Resolves rated PendingCriticImport rows for Cosmic Circus (Founding Critic #2):
 *  1. Cleans quote-wrapped editorial headlines into exact movie/TV titles
 *  2. Matches existing DB titles FIRST (0 TMDB / 0 MDBList / 0 Gemini calls!)
 *  3. For genuinely missing movies/TV shows, fetches TMDB + MDBList metadata & computes
 *     calibrated Founder's Cut score (NO Gemini AI written review — 0 Gemini calls!)
 *  4. Attaches Cosmic Circus's score, excerpt & outbound review URL, updates scores,
 *     and marks pending rows ATTACHED (or DISMISSED for non-movie/TV games/episodes).
 */

const TODAY_GMT_ISO = new Date().toISOString().slice(0, 10);
const MAX_NEW_TITLES = Number(process.argv[2] || "120");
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
  const sa = stripArticle(na);
  const sb = stripArticle(nb);
  return sa.length >= 3 && sa === sb;
}

interface OverrideSpec {
  title?: string;
  mediaType?: MediaType;
  year?: number;
  seasonNumber?: number;
  dismissReason?: string;
}

// Explicit high-precision overrides for truncated headlines, retrospectives, multi-film posts, and non-film games
const URL_OVERRIDES: Record<string, OverrideSpec> = {
  // Non-movies / video games / single TV episode / double-feature / second-opinion duplicate -> dismiss cleanly
  "devil-may-cry-hd-collection-review": { dismissReason: "Video game review" },
  "street-fighter-30th-anniversary-collection-game-review": { dismissReason: "Video game review" },
  "the-simpsons-treehouse-of-horror-xxxvii-review-2026": { dismissReason: "Single episode review" },
  "review-revisiting-jordan-peele-films-get-out-and-us": { dismissReason: "Double-feature retrospective (2 films)" },
  "second-opinion-morbius-is-better": { dismissReason: "Duplicate second-opinion review (keeping primary Morbius review)" },

  // Truncated / tricky headlines or retrospectives with exact release year & type
  "lee-cronins-the-mummy-movie-review": { title: "Lee Cronin's The Mummy", mediaType: "MOVIE", year: 2026 },
  "good-luck-have-fun-dont-die-movie-review": { title: "Good Luck, Have Fun, Don't Die", mediaType: "MOVIE", year: 2026 },
  "happy-feet-movie-review": { title: "Happy Feet", mediaType: "MOVIE", year: 2006 },
  "maul-shadow-lord-season1-review": { title: "Star Wars: Maul - Shadow Lord", mediaType: "TV_SERIES", year: 2026, seasonNumber: 1 },
  "steel-ball-run-jojos-bizarre-adventure-part-1-review": { title: "JoJo's Bizarre Adventure", mediaType: "TV_SERIES", year: 2012 },
  "apple-tv-finch-spoiler-free-review": { title: "Finch", mediaType: "MOVIE", year: 2021 },
  "werewolf-by-night-early-review": { title: "Werewolf by Night", mediaType: "MOVIE", year: 2022 },
  "super-sons-review": { title: "Batman and Superman: Battle of the Super Sons", mediaType: "MOVIE", year: 2022 },
  "apollo-review": { title: "Apollo 10½: A Space Age Childhood", mediaType: "MOVIE", year: 2022 },
  "doctor-who-review-for-season-13-premiere-the-halloween-apocalypse": { title: "Doctor Who", mediaType: "TV_SERIES", year: 2005, seasonNumber: 13 },
  "review-dcs-legends-of-tomorrow-season-7-premiere": { title: "DC's Legends of Tomorrow", mediaType: "TV_SERIES", year: 2016, seasonNumber: 7 },
  "across-the-spider-verse-review": { title: "Spider-Man: Across the Spider-Verse", mediaType: "MOVIE", year: 2023 },
  "review-spider-man-across-the-spider-verse-is-an-animated-masterwork": { title: "Spider-Man: Across the Spider-Verse", mediaType: "MOVIE", year: 2023 },
  "spoiler-free-eternals-review": { title: "Eternals", mediaType: "MOVIE", year: 2021 },
  "spoiler-free-dune-review-an-immersive-experience-like-none-other": { title: "Dune", mediaType: "MOVIE", year: 2021 },
  "revisiting-karl-urbans-dredd-on-its-10th-anniversary": { title: "Dredd", mediaType: "MOVIE", year: 2012 },
  "retro-review-doctor-who-the-movie": { title: "Doctor Who", mediaType: "MOVIE", year: 1996 },
  "looking-back-at-venom-while-preparing-for-carnage": { title: "Venom", mediaType: "MOVIE", year: 2018 },
  "marvels-what-if-episode-one-review-here-comes-captain-carter": { title: "What If...?", mediaType: "TV_SERIES", year: 2021, seasonNumber: 1 },
  "review-tick-tick-boom-focuses-on-passion-and-self-isolation": { title: "tick, tick... BOOM!", mediaType: "MOVIE", year: 2021 },
  "review-mission-impossible-dead-reckoning-part-one-is-an-exhilarating-adventure": { title: "Mission: Impossible - Dead Reckoning Part One", mediaType: "MOVIE", year: 2023 },
  "review-among-the-stars-on-disney-plus": { title: "Among the Stars", mediaType: "TV_SERIES", year: 2021 },
  "review-netflixs-troll-is-a-fantastic-nordic-folklore-film": { title: "Troll", mediaType: "MOVIE", year: 2022 },
  "review-weird-the-al-yankovic-story-weird-fun-for-all": { title: "Weird: The Al Yankovic Story", mediaType: "MOVIE", year: 2022 },
  "review-expend4bles-is-a-serviceable-sequel-that-keeps-the-action-franchise-going": { title: "Expend4bles", mediaType: "MOVIE", year: 2023 },
  "review-roald-dahls-the-wonderful-story-of-henry-sugar": { title: "The Wonderful Story of Henry Sugar", mediaType: "MOVIE", year: 2023 },
  "review-dont-look-up-all-the-makings-of-a-great-movie-but-it-wasnt": { title: "Don't Look Up", mediaType: "MOVIE", year: 2021 },
  "review-the-popes-exorcist-is-a-ridiculously-fun-time": { title: "The Pope's Exorcist", mediaType: "MOVIE", year: 2023 },
  "review-five-nights-at-freddys-is-flawed-but-forgivable": { title: "Five Nights at Freddy's", mediaType: "MOVIE", year: 2023 },
  "review-netflixs-the-magicians-elephant": { title: "The Magician's Elephant", mediaType: "MOVIE", year: 2023 },
  "smile-the-worse-is-yet-to-come-review": { dismissReason: "Book / non-film review" },
  "ride-or-die-review": { title: "Ride or Die", mediaType: "MOVIE", year: 2026 },
  "the-saviors-movie-review": { title: "The Saviors", mediaType: "MOVIE", year: 2026 },
  "sundance-film-festival-2026-levitating-movie-review": { title: "Levitating", mediaType: "MOVIE", year: 2026 },
  "i-love-boosters-movie-review": { title: "I Love Boosters", mediaType: "MOVIE", year: 2026 },
  "the-devil-wears-prada-2-film-review": { title: "The Devil Wears Prada 2", mediaType: "MOVIE", year: 2026 },
  "apex-movie-review-netflix": { title: "Apex", mediaType: "MOVIE", year: 2026 },
  "the-drama-movie-review-a24": { title: "The Drama", mediaType: "MOVIE", year: 2026 },
  "war-machine-movie-review": { title: "War Machine", mediaType: "MOVIE", year: 2026 },
  "emerald-fennells-wuthering-heights-movie-review": { title: "Wuthering Heights", mediaType: "MOVIE", year: 2026 },
  "jason-statham-shelter-movie-review": { title: "Shelter", mediaType: "MOVIE", year: 2026 },
  "ready-or-not-2-here-i-come-review": { title: "Ready or Not: Here I Come", mediaType: "MOVIE", year: 2026 },
  "star-wars-the-mandalorian-and-grogu-is-less-than-stellar": { title: "The Mandalorian and Grogu", mediaType: "MOVIE", year: 2026 },
  "love-me-review": { title: "Love Me", mediaType: "MOVIE", year: 2024 },
  "review-alienoid-return-to-the-future-changes-the-game-of-time-travel-movies": { title: "Alienoid: Return to the Future", mediaType: "MOVIE", year: 2024 },
};

function urlSlug(sourceUrl: string): string {
  try {
    const u = new URL(sourceUrl);
    return u.pathname.replace(/^\/+|\/+$/g, "").toLowerCase();
  } catch {
    return sourceUrl.toLowerCase();
  }
}

function cleanHeadlineTitle(raw: string): string {
  const s = raw.trim();

  // Case 1: Full quoted title inside ‘...’ or “...”
  const fullCurlySingle = s.match(/‘([^’]{2,80})’/);
  if (fullCurlySingle) return fullCurlySingle[1].trim();
  const fullCurlyDouble = s.match(/“([^”]{2,80})”/);
  if (fullCurlyDouble) return fullCurlyDouble[1].trim();

  // Case 2: Unclosed opening curly quote at end (e.g. "Gothic Romance and Dark Comedy Dominate ‘Lisa Frankenstein")
  const trailingOpen = s.match(/‘([^’]{2,80})$/);
  if (trailingOpen) return trailingOpen[1].trim();

  // Case 3: Title at start ending with closing curly quote (e.g. "Poor Things’ is a Bizarre...", "The Batman’ is a...")
  const leadingClosed = s.match(/^([^‘’]{2,85})’(?:\s|$|-|–|—|:)/);
  if (leadingClosed) {
    return leadingClosed[1]
      .replace(/^(?:Review|Film Review|Movie Review|Spoiler[- ]Free)\s*:?\s*/i, "")
      .trim();
  }

  return s
    .replace(/^(?:Review|Film Review|Movie Review|Spoiler[- ]Free)\s*:?\s*/i, "")
    .replace(/\s*\(spoiler[- ]?free\)\s*$/i, "")
    .replace(/\s*\(spoilers?\)\s*$/i, "")
    .trim();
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
  const liz = await prisma.user.findUnique({
    where: { email: "cosmiccirc@gmail.com" },
    select: { id: true, name: true, isCritic: true },
  });
  if (!liz || !liz.isCritic) {
    throw new Error("Cosmic Circus Approved Critic account not found.");
  }

  const beforeReviews = await prisma.roomReview.count({ where: { userId: liz.id } });
  const beforeTitles = await prisma.title.count();

  const pendingRows = await prisma.pendingCriticImport.findMany({
    where: { userId: liz.id, status: "PENDING" },
    orderBy: { publishedAt: "desc" },
  });

  const ratedRows = pendingRows.filter(
    (r) => r.score !== null && isValidSteppedScore(r.score)
  );

  // Preload all existing DB titles once so matching existing titles uses ZERO external API calls
  const existingTitles = await prisma.title.findMany({
    select: {
      id: true,
      title: true,
      type: true,
      releaseYear: true,
      tmdbId: true,
      seasons: true,
    },
  });

  console.log(`\n=== Cosmic Circus Pending Queue Resolver (cap=${MAX_NEW_TITLES}, dryRun=${DRY_RUN}, todayGMT=${TODAY_GMT_ISO}) ===`);
  console.log(`Starting -> DB titles: ${beforeTitles} | Cosmic Circus live reviews: ${beforeReviews}`);
  console.log(`Pending rows total: ${pendingRows.length} | Rated pending rows: ${ratedRows.length}\n`);

  let newTitlesCreated = 0;
  let newUpcomingCreated = 0;
  let matchedExisting = 0;
  let reviewsCreated = 0;
  let duplicateReviewRowsResolved = 0;
  let dismissedCount = 0;
  let skippedNoMatch = 0;
  let skippedNoScoreOrMedia = 0;
  let tmdbCalls = 0;
  let mdblistDetailCalls = 0;
  const touchedTitleIds = new Set<string>();
  const skippedList: string[] = [];

  for (const row of ratedRows) {
    const slugKey = urlSlug(row.sourceUrl);
    const override = URL_OVERRIDES[slugKey];

    if (override?.dismissReason) {
      if (!DRY_RUN) {
        await prisma.pendingCriticImport.update({
          where: { id: row.id },
          data: { status: "DISMISSED" },
        });
      }
      dismissedCount += 1;
      console.log(`  × [DISMISSED: ${override.dismissReason}] ${row.extractedTitle}`);
      continue;
    }

    const cleanTitle = override?.title ?? cleanHeadlineTitle(row.extractedTitle);
    const inferredType: MediaType | null =
      override?.mediaType ??
      (row.mediaType === "MOVIE" || row.mediaType === "TV_SERIES" ? row.mediaType : null);
    const publishedYear = row.publishedAt ? row.publishedAt.getUTCFullYear() : null;
    const targetYear = override?.year ?? row.releaseYear ?? publishedYear;
    const effectiveSeasonHint = override?.seasonNumber ?? row.seasonNumber ?? 0;

    // Step 1: Try matching an existing DB title first (0 API calls!)
    const dbHits = existingTitles.filter((t) => {
      if (inferredType && t.type !== inferredType) return false;
      if (!titlesMatchClosely(t.title, cleanTitle)) return false;
      if (targetYear && Math.abs(t.releaseYear - targetYear) > 3) return false;
      return true;
    });

    let titleRow: {
      id: string;
      title: string;
      type: string;
      releaseYear: number;
      seasons: unknown;
    } | null = null;

    if (dbHits.length > 0) {
      dbHits.sort((a, b) => {
        const da = targetYear ? Math.abs(a.releaseYear - targetYear) : 0;
        const db = targetYear ? Math.abs(b.releaseYear - targetYear) : 0;
        return da - db;
      });
      titleRow = dbHits[0];
      matchedExisting += 1;
      console.log(`  = [EXISTING DB | CC:${row.score}] ${titleRow.title} (${titleRow.releaseYear}) <- "${cleanTitle}"`);
    } else {
      // Step 2: Need to search TMDB & possibly create new title
      if (newTitlesCreated + newUpcomingCreated >= MAX_NEW_TITLES) {
        console.log(`\nReached safe daily cap of ${MAX_NEW_TITLES} new titles. Stopping cleanly.`);
        break;
      }

      try {
        const searchResults = inferredType
          ? await searchTmdb(cleanTitle, inferredType)
          : [
              ...(await searchTmdb(cleanTitle, "MOVIE")),
              ...(await searchTmdb(cleanTitle, "TV_SERIES")),
            ];
        tmdbCalls += inferredType ? 1 : 2;
        await delay(90);

        const exactHits = searchResults.filter((r) => {
          if (!r.posterUrl) return false;
          if (inferredType && r.type !== inferredType) return false;
          if (!titlesMatchClosely(r.title, cleanTitle)) {
            // Also allow exact prefix match when TMDB adds franchise prefix like "Star Wars: ..."
            const nt = normalizeTitle(r.title);
            const nc = normalizeTitle(cleanTitle);
            if (!(nc.length >= 6 && (nt.endsWith(nc) || nc.endsWith(nt)))) {
              return false;
            }
          }
          if (targetYear && r.releaseYear && Math.abs(r.releaseYear - targetYear) > 3) {
            return false;
          }
          return true;
        });

        if (exactHits.length === 0) {
          skippedNoMatch += 1;
          skippedList.push(`${cleanTitle} (${targetYear ?? "?"}) [${slugKey}]`);
          console.log(`  ? [NO TMDB MATCH] "${cleanTitle}" (year=${targetYear ?? "?"}, url=${slugKey})`);
          continue;
        }

        const best = [...exactHits].sort((a, b) => {
          const da = targetYear && a.releaseYear ? Math.abs(a.releaseYear - targetYear) : 5;
          const db = targetYear && b.releaseYear ? Math.abs(b.releaseYear - targetYear) : 5;
          return da - db;
        })[0];

        // Double-check DB by tmdbId + type before calling getTmdbFullDetails
        const byTmdb = await prisma.title.findFirst({
          where: { tmdbId: best.tmdbId, type: best.type },
          select: { id: true, title: true, type: true, releaseYear: true, seasons: true },
        });

        if (byTmdb) {
          titleRow = byTmdb;
          matchedExisting += 1;
          console.log(`  = [EXISTING TMDB | CC:${row.score}] ${titleRow.title} (${titleRow.releaseYear})`);
        } else if (DRY_RUN) {
          newTitlesCreated += 1;
          console.log(`  + [DRY-RUN CREATE | CC:${row.score}] ${best.title} (${best.type}, ${best.releaseYear})`);
          continue;
        } else {
          const details = await getTmdbFullDetails(best.tmdbId, best.type);
          tmdbCalls += 1;
          mdblistDetailCalls += 1;
          await delay(140);

          if (!details.posterUrl || !details.intro || details.intro.trim().length < 20) {
            skippedNoScoreOrMedia += 1;
            skippedList.push(`${details.title} (missing poster/intro)`);
            continue;
          }

          if (details.imdbId) {
            const byImdb = await prisma.title.findUnique({
              where: { imdbId: details.imdbId },
              select: { id: true, title: true, type: true, releaseYear: true, seasons: true },
            });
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
              skippedList.push(`${details.title} (no platform scores)`);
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
                foundersCutReview: null, // Skip Gemini review — add later!
                imdbScore: isUpcoming ? null : details.imdbScore,
                rottenTomatoesScore: isUpcoming ? null : details.rottenTomatoesScore,
                metacriticScore: isUpcoming ? null : details.metacriticScore,
                letterboxdScore: isUpcoming ? null : details.letterboxdScore,
                traktScore: isUpcoming ? null : details.traktScore,
              },
              select: { id: true, title: true, type: true, releaseYear: true, seasons: true },
            });

            titleRow = created;
            existingTitles.push({
              id: created.id,
              title: created.title,
              type: created.type,
              releaseYear: created.releaseYear,
              tmdbId: details.tmdbId,
              seasons: created.seasons,
            });

            if (isUpcoming) {
              newUpcomingCreated += 1;
              console.log(`  + [COMING SOON | CC:${row.score}] ${created.title} (${relIso ?? "TBA"})`);
            } else {
              newTitlesCreated += 1;
              console.log(`  + [NEW FC:${finalScore} | CC:${row.score}] ${created.title} (${created.type}, ${relIso})`);
            }
          }
        }
      } catch (err) {
        skippedNoMatch += 1;
        skippedList.push(`${cleanTitle} (error: ${err instanceof Error ? err.message : String(err)})`);
        console.warn(`  ! Error for "${cleanTitle}":`, err instanceof Error ? err.message : err);
        continue;
      }
    }

    if (!titleRow || DRY_RUN) continue;

    // Step 3: Attach Cosmic Circus critic review (never overwriting existing review!)
    const parsedSeasons =
      titleRow.type === "TV_SERIES" ? parseStoredSeasons(titleRow.seasons) : [];
    const effectiveSeason =
      titleRow.type === "TV_SERIES" &&
      parsedSeasons.length > 1 &&
      effectiveSeasonHint > 0 &&
      parsedSeasons.some((s) => s.seasonNumber === effectiveSeasonHint)
        ? effectiveSeasonHint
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
          score: row.score!,
          comment: row.excerpt ? row.excerpt.slice(0, 360) : null,
          externalReviewUrl: row.sourceUrl,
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

  const afterReviews = await prisma.roomReview.count({ where: { userId: liz.id } });
  const afterTitles = await prisma.title.count();
  const remainingRatedPending = await prisma.pendingCriticImport.count({
    where: { userId: liz.id, status: "PENDING", score: { gt: 0 } },
  });
  const remainingAllPending = await prisma.pendingCriticImport.count({
    where: { userId: liz.id, status: "PENDING" },
  });

  console.log(
    `\n=== COSMIC CIRCUS PENDING QUEUE SUMMARY ===\n` +
      `  = Matched existing DB titles: ${matchedExisting}\n` +
      `  + New live titles created:    ${newTitlesCreated}\n` +
      `  + New upcoming titles added:  ${newUpcomingCreated}\n` +
      `  ★ New Cosmic Circus reviews:  ${reviewsCreated}\n` +
      `  ✓ Duplicate pending resolved: ${duplicateReviewRowsResolved}\n` +
      `  × Dismissed non-film items:   ${dismissedCount}\n` +
      `  · Skipped (no TMDB match):    ${skippedNoMatch}\n` +
      `  · Skipped (no score/media):   ${skippedNoScoreOrMedia}\n` +
      `  API usage -> TMDB calls: ~${tmdbCalls} | MDBList calls: ~${mdblistDetailCalls} | Gemini calls: 0\n` +
      `  Totals -> DB Titles: ${beforeTitles} -> ${afterTitles} | Cosmic Circus live reviews: ${beforeReviews} -> ${afterReviews}\n` +
      `  Pending remaining -> Rated: ${remainingRatedPending} | All (incl. unrated): ${remainingAllPending}\n`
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
