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
import {
  buildShortExcerpt,
  decodeHtmlEntities,
  extractRatingFromPost,
  extractTitleMetadata,
  normalizeCanonicalArticleUrl,
} from "../src/lib/criticImporter";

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
  skipReason?: string;
}

const SLUG_OVERRIDES: Record<string, OverrideSpec> = {
  // Known non-film / multi-film / duplicate / unreleased without TMDB poster
  "the-saviors-movie-review": { skipReason: "2027 festival release — no TMDB poster yet (already in Pending)" },
  "smile-the-worse-is-yet-to-come-review": { skipReason: "Book / non-film review" },
  "review-revisiting-jordan-peele-films-get-out-and-us": { skipReason: "Double-feature retrospective (2 films)" },
  "second-opinion-morbius-is-better": { skipReason: "Duplicate second-opinion review" },
  "review-justice-league-crisis-on-infinite-earths-trilogy": { skipReason: "3-part trilogy compilation review" },
  "avengers-doomsday-spoiler-review": { title: "Avengers: Doomsday", mediaType: "MOVIE", year: 2026 },
  "spider-man-brand-new-day-movie-review": { title: "Spider-Man: Brand New Day", mediaType: "MOVIE", year: 2026 },
  "superman-movie-spoiler-review": { title: "Superman", mediaType: "MOVIE", year: 2025 },
  "captain-america-brave-new-world-movie-review-spoilers": { title: "Captain America: Brave New World", mediaType: "MOVIE", year: 2025 },
  "review-blue-beetle-is-a-heart-filled-shot-in-the-arm-for-dc-films": { title: "Blue Beetle", mediaType: "MOVIE", year: 2023 },
  "exit-8-movie-review": { title: "Exit 8", mediaType: "MOVIE", year: 2025 },
  "28-years-later-the-bone-temple-movie-review": { title: "28 Years Later: The Bone Temple", mediaType: "MOVIE", year: 2026 },
  "dorothys-role-holds-wicked-for-good-back-from-perfection": { title: "Wicked: For Good", mediaType: "MOVIE", year: 2025 },
  "one-battle-after-another-movie-review": { title: "One Battle After Another", mediaType: "MOVIE", year: 2025 },
  "demon-slayer-kimetsu-no-yaiba-the-movie-infinity-castle-review": { title: "Demon Slayer: Kimetsu no Yaiba Infinity Castle", mediaType: "MOVIE", year: 2025 },
  "wake-up-dead-man-a-knives-out-mystery-movie-review": { title: "Wake Up Dead Man: A Knives Out Mystery", mediaType: "MOVIE", year: 2025 },
  "fantasia-fest-2025-review-together-provokes-without-much-substance": { title: "Together", mediaType: "MOVIE", year: 2025 },
  "bad-guys-2-movie-review": { title: "The Bad Guys 2", mediaType: "MOVIE", year: 2025 },
  "the-fantastic-four-first-steps-movie-review": { title: "The Fantastic Four: First Steps", mediaType: "MOVIE", year: 2025 },
  "kelly-marie-tran-control-freak-movie-review": { title: "Control Freak", mediaType: "MOVIE", year: 2025 },
  "osgood-perkins-the-monkey-movie-review": { title: "The Monkey", mediaType: "MOVIE", year: 2025 },
  "apple-tvs-the-gorge-movie-review": { title: "The Gorge", mediaType: "MOVIE", year: 2025 },
  "companion-movie-review": { title: "Companion", mediaType: "MOVIE", year: 2025 },
  "universals-wolf-man-movie-review": { title: "Wolf Man", mediaType: "MOVIE", year: 2025 },
  "lord-of-the-rings-the-war-of-the-rohirrim-review": { title: "The Lord of the Rings: The War of the Rohirrim", mediaType: "MOVIE", year: 2024 },
  "ibelin-movie-documentary-review": { title: "The Remarkable Life of Ibelin", mediaType: "MOVIE", year: 2024 },
  "movie-review-andrew-garfield-florence-pugh-we-live-in-time": { title: "We Live in Time", mediaType: "MOVIE", year: 2024 },
  "transformers-one-movie-review": { title: "Transformers One", mediaType: "MOVIE", year: 2024 },
  "prime-video-jackpot-review-awkwafina": { title: "Jackpot!", mediaType: "MOVIE", year: 2024 },
  "review-baby-assassins-nice-days-movie": { title: "Baby Assassins: Nice Days", mediaType: "MOVIE", year: 2024 },
  "review-out-of-the-shadow-movie": { title: "Out of the Shadow", mediaType: "MOVIE", year: 2024 },
  "review-tatsumi-movie": { title: "Tatsumi", mediaType: "MOVIE", year: 2024 },
  "review-penalty-loop": { title: "Penalty Loop", mediaType: "MOVIE", year: 2024 },
  "brave-citizen-review": { title: "Brave Citizen", mediaType: "MOVIE", year: 2023 },
  "review-twisters-screenx-experience": { title: "Twisters", mediaType: "MOVIE", year: 2024 },
  "longlegs-review-neon": { title: "Longlegs", mediaType: "MOVIE", year: 2024 },
  "maxxxine-review-a24": { title: "MaXXXine", mediaType: "MOVIE", year: 2024 },
  "horizon-an-america-saga-chapter-one-review": { title: "Horizon: An American Saga - Chapter 1", mediaType: "MOVIE", year: 2024 },
  "pablo-bergers-animated-film-robot-dreams-review": { title: "Robot Dreams", mediaType: "MOVIE", year: 2023 },
  "ministry-of-ungentlemanly-warfare-review-guy-ritchie": { title: "The Ministry of Ungentlemanly Warfare", mediaType: "MOVIE", year: 2024 },
  "civil-war-movie-review": { title: "Civil War", mediaType: "MOVIE", year: 2024 },
  "review-the-first-omen-is-the-perfect-horror-prequel": { title: "The First Omen", mediaType: "MOVIE", year: 2024 },

  // Items 41-71 high-precision overrides
  "the-simpsons-treehouse-of-horror-xxxvii-review-2026": { skipReason: "Single TV episode review" },
  "stargirl-still-shines-in-season-2-premiere": { skipReason: "Duplicate S2 premiere (already have S2 finale 5/5)" },
  "gran-turismo-review": { title: "Gran Turismo", mediaType: "MOVIE", year: 2023 },
  "review-tetris-fails-to-assemble-excitement": { title: "Tetris", mediaType: "MOVIE", year: 2023 },
  "review-john-wick-chapter-4-is-excessively-action-packed": { title: "John Wick: Chapter 4", mediaType: "MOVIE", year: 2023 },
  "thor-love-and-thunder-review": { title: "Thor: Love and Thunder", mediaType: "MOVIE", year: 2022 },
  "doctor-strange-in-the-multiverse-of-madness-spoiler-review": { title: "Doctor Strange in the Multiverse of Madness", mediaType: "MOVIE", year: 2022 },
  "review-sonic-2": { title: "Sonic the Hedgehog 2", mediaType: "MOVIE", year: 2022 },
  "review-uncharted-explores-new-territory-but-reinvents-too-much": { title: "Uncharted", mediaType: "MOVIE", year: 2022 },
  "spider-man-no-way-home-spoiler-review": { title: "Spider-Man: No Way Home", mediaType: "MOVIE", year: 2021 },
  "shang-chi-and-the-legend-of-the-ten-rings-review": { title: "Shang-Chi and the Legend of the Ten Rings", mediaType: "MOVIE", year: 2021 },
  "review-aquaman-and-the-lost-kingdom-ends-the-dceu-in-disaster": { title: "Aquaman and the Lost Kingdom", mediaType: "MOVIE", year: 2023 },
  "review-the-guardians-of-the-galaxy-holiday-special": { title: "The Guardians of the Galaxy Holiday Special", mediaType: "MOVIE", year: 2022 },
  "rebuild-the-galaxy-pieces-of-the-past-star-wars-lego": { title: "LEGO Star Wars: Rebuild the Galaxy", mediaType: "TV_SERIES", year: 2024, seasonNumber: 2 },
  "limitless-season-2-review-chris-hemsworth": { title: "Limitless with Chris Hemsworth", mediaType: "TV_SERIES", year: 2022, seasonNumber: 2 },
  "daredevil-born-again-two-episode-premiere-review-with-spoilers": { title: "Daredevil: Born Again", mediaType: "TV_SERIES", year: 2025, seasonNumber: 1 },
  "cbs-watson-brings-new-life-to-a-classic-character": { title: "Watson", mediaType: "TV_SERIES", year: 2025 },
  "superman-lois-a-breathtaking-finale-and-emotional-goodbye": { title: "Superman & Lois", mediaType: "TV_SERIES", year: 2021, seasonNumber: 4 },
  "review-solo-leveling-is-a-groundbreaking-anime-phenomenon": { title: "Solo Leveling", mediaType: "TV_SERIES", year: 2024, seasonNumber: 1 },
  "doom-patrol-season-4-part-2-review-emotional-ending-with-focus-on-the-main-characters": { title: "Doom Patrol", mediaType: "TV_SERIES", year: 2019, seasonNumber: 4 },
  "review-secret-invasion-is-wasted-potential": { title: "Secret Invasion", mediaType: "TV_SERIES", year: 2023 },
  "bungo-stray-dogs-season-5-premiere-sparks-hope-for-the-future": { title: "Bungo Stray Dogs", mediaType: "TV_SERIES", year: 2016, seasonNumber: 5 },
  "review-new-3-part-documentary-superpowered-the-dc-story": { title: "Superpowered: The DC Story", mediaType: "TV_SERIES", year: 2023 },
  "review-the-flash-finale": { title: "The Flash", mediaType: "TV_SERIES", year: 2014, seasonNumber: 9 },
  "review-pennyworth-season-3": { title: "Pennyworth", mediaType: "TV_SERIES", year: 2019, seasonNumber: 3 },
  "review-she-hulk-attorney-at-law-is-chaotic-but-worth-watching": { title: "She-Hulk: Attorney at Law", mediaType: "TV_SERIES", year: 2022 },
};

function cleanQuotedHeadline(rawHtml: string, fallback: string): string {
  const s = decodeHtmlEntities(rawHtml.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  const fullSingle = s.match(/‘([^’]{2,90})’/);
  if (fullSingle) {
    const t = fullSingle[1].replace(/\s+Review$/i, "").trim();
    if (t.length >= 2) return t;
  }
  const fullDouble = s.match(/“([^”]{2,90})”/);
  if (fullDouble) {
    const t = fullDouble[1].replace(/\s+Review$/i, "").trim();
    if (t.length >= 2) return t;
  }
  return fallback.replace(/\s+Review$/i, "").trim();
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

async function fetchAllCatPosts(catId: number) {
  const all: any[] = [];
  let page = 1;
  let totalPages = 1;
  while (page <= totalPages) {
    const res = await fetch(
      `https://thecosmiccircus.com/wp-json/wp/v2/posts?per_page=100&page=${page}&categories=${catId}&_fields=id,slug,link,date_gmt,categories,title,content`
    );
    if (!res.ok) break;
    if (page === 1) totalPages = Number(res.headers.get("x-wp-totalpages") || 1);
    const batch = await res.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    all.push(...batch);
    page++;
  }
  return all;
}

async function main() {
  const liz = await prisma.user.findUnique({
    where: { email: "cosmiccirc@gmail.com" },
    select: { id: true, name: true, isCritic: true },
  });
  if (!liz || !liz.isCritic) throw new Error("Cosmic Circus account not found");

  const beforeTitles = await prisma.title.count();
  const liveReviews = await prisma.roomReview.findMany({
    where: { userId: liz.id },
    select: { titleId: true, seasonNumber: true, externalReviewUrl: true },
  });
  const beforeReviews = liveReviews.length;
  const liveUrlSet = new Set(
    liveReviews
      .map((r) => (r.externalReviewUrl ? normalizeCanonicalArticleUrl(r.externalReviewUrl) : ""))
      .filter(Boolean)
  );
  const liveTitleSeasonSet = new Set(
    liveReviews.map((r) => `${r.titleId}:${r.seasonNumber}`)
  );

  const existingTitles = await prisma.title.findMany({
    select: { id: true, title: true, type: true, releaseYear: true, tmdbId: true, seasons: true },
  });

  const cats = (await (
    await fetch("https://thecosmiccircus.com/wp-json/wp/v2/categories?per_page=100")
  ).json()) as Array<{ id: number; slug: string }>;
  const movieCat = cats.find((c) => c.slug === "movie-reviews");
  const tvCat = cats.find((c) => c.slug === "series-specials-reviews");
  const excludedIds = new Set(
    cats
      .filter((c) =>
        [
          "game-reviews",
          "product-reviews",
          "book-reviews",
          "comics-reviews",
          "concerts",
          "podcast",
          "theatre-plays-musicals-shows",
          "what-to-expect",
        ].includes(c.slug)
      )
      .map((c) => c.id)
  );

  const uniquePosts = new Map<string, { post: any; hintType: MediaType }>();
  if (movieCat) {
    for (const p of await fetchAllCatPosts(movieCat.id)) {
      uniquePosts.set(normalizeCanonicalArticleUrl(p.link), { post: p, hintType: "MOVIE" });
    }
  }
  if (tvCat) {
    for (const p of await fetchAllCatPosts(tvCat.id)) {
      const k = normalizeCanonicalArticleUrl(p.link);
      if (!uniquePosts.has(k)) uniquePosts.set(k, { post: p, hintType: "TV_SERIES" });
    }
  }

  console.log(`\n=== Cosmic Circus Complete Archive Sweep (cap=${MAX_NEW_TITLES}, dryRun=${DRY_RUN}) ===`);
  console.log(`Starting -> DB titles: ${beforeTitles} | Cosmic Circus live reviews: ${beforeReviews}\n`);

  let newTitlesCreated = 0;
  let newUpcomingCreated = 0;
  let matchedExisting = 0;
  let reviewsCreated = 0;
  let skippedAlreadyReviewed = 0;
  let skippedOverride = 0;
  let skippedNoMatch = 0;
  let queuedForTomorrow = 0;
  let tmdbCalls = 0;
  let mdblistCalls = 0;
  const touchedTitleIds = new Set<string>();
  const unmatchedLog: string[] = [];

  for (const [canonUrl, { post, hintType }] of uniquePosts) {
    if (liveUrlSet.has(canonUrl)) continue;
    if ((post.categories || []).some((id: number) => excludedIds.has(id))) continue;

    const rawTitleHtml = post.title?.rendered || "";
    const contentHtml = post.content?.rendered || "";
    const rating = extractRatingFromPost(rawTitleHtml, contentHtml);
    if (!rating || !isValidSteppedScore(rating.convertedScore) || rating.convertedScore <= 0) {
      continue;
    }

    const slugKey = String(post.slug || "").toLowerCase();
    const override = SLUG_OVERRIDES[slugKey];
    if (override?.skipReason) {
      skippedOverride += 1;
      console.log(`  × [SKIP: ${override.skipReason}] ${slugKey}`);
      continue;
    }

    const meta = extractTitleMetadata(rawTitleHtml, contentHtml, hintType);
    const cleanTitle = override?.title ?? cleanQuotedHeadline(rawTitleHtml, meta.extractedTitle);
    const mediaType: MediaType = override?.mediaType ?? meta.inferredType ?? hintType;
    const publishedYear = post.date_gmt ? Number(String(post.date_gmt).slice(0, 4)) : null;
    const targetYear = override?.year ?? meta.releaseYearHint ?? publishedYear;
    const seasonHint = override?.seasonNumber ?? meta.seasonNumber ?? 0;
    const excerpt = buildShortExcerpt(rawTitleHtml, contentHtml);

    // Step 1: Match existing DB title first (0 API calls!)
    const dbHits = existingTitles.filter((t) => {
      if (t.type !== mediaType) return false;
      if (!titlesMatchClosely(t.title, cleanTitle)) return false;
      if (targetYear && Math.abs(t.releaseYear - targetYear) > 3) return false;
      return true;
    });

    let titleRow: { id: string; title: string; type: string; releaseYear: number; seasons: unknown } | null = null;
    if (dbHits.length > 0) {
      dbHits.sort((a, b) => Math.abs(a.releaseYear - (targetYear ?? a.releaseYear)) - Math.abs(b.releaseYear - (targetYear ?? b.releaseYear)));
      titleRow = dbHits[0];

      const parsedSeasons = titleRow.type === "TV_SERIES" ? parseStoredSeasons(titleRow.seasons) : [];
      const effectiveSeason =
        titleRow.type === "TV_SERIES" && parsedSeasons.length > 1 && seasonHint > 0 && parsedSeasons.some((s) => s.seasonNumber === seasonHint)
          ? seasonHint
          : 0;

      if (liveTitleSeasonSet.has(`${titleRow.id}:${effectiveSeason}`)) {
        skippedAlreadyReviewed += 1;
        console.log(`  · [ALREADY REVIEWED] ${titleRow.title} (S${effectiveSeason}) <- ${slugKey}`);
        continue;
      }

      matchedExisting += 1;
      console.log(`  = [EXISTING DB | CC:${rating.convertedScore}] ${titleRow.title} (${titleRow.releaseYear}) <- "${cleanTitle}"`);
    } else {
      if (newTitlesCreated + newUpcomingCreated >= MAX_NEW_TITLES) {
        if (!DRY_RUN) {
          await prisma.pendingCriticImport.upsert({
            where: { userId_sourceUrl: { userId: liz.id, sourceUrl: post.link } },
            create: {
              userId: liz.id,
              sourceUrl: post.link,
              rawTitle: meta.rawTitle,
              extractedTitle: cleanTitle,
              mediaType,
              seasonNumber: seasonHint,
              releaseYear: targetYear,
              score: rating.convertedScore,
              originalRating: rating.originalRating,
              excerpt: excerpt || null,
              publishedAt: post.date_gmt ? new Date(`${post.date_gmt}Z`) : null,
              status: "PENDING",
            },
            update: { status: "PENDING" },
          });
        }
        queuedForTomorrow += 1;
        continue;
      }

      try {
        const results = await searchTmdb(cleanTitle, mediaType);
        tmdbCalls += 1;
        await delay(90);

        const hits = results.filter((r) => {
          if (!r.posterUrl) return false;
          if (r.type !== mediaType) return false;
          if (!titlesMatchClosely(r.title, cleanTitle)) {
            const nt = normalizeTitle(r.title);
            const nc = normalizeTitle(cleanTitle);
            if (!(nc.length >= 6 && (nt.includes(nc) || nc.includes(nt)))) return false;
          }
          if (targetYear && r.releaseYear && Math.abs(r.releaseYear - targetYear) > 3) return false;
          return true;
        });

        if (hits.length === 0) {
          skippedNoMatch += 1;
          unmatchedLog.push(`${cleanTitle} (${mediaType}, ${targetYear ?? "?"}) [${slugKey}]`);
          console.log(`  ? [NO TMDB MATCH] "${cleanTitle}" (${mediaType}, ${targetYear ?? "?"}) [${slugKey}]`);
          continue;
        }

        const best = [...hits].sort((a, b) => {
          const da = targetYear && a.releaseYear ? Math.abs(a.releaseYear - targetYear) : 5;
          const db = targetYear && b.releaseYear ? Math.abs(b.releaseYear - targetYear) : 5;
          return da - db;
        })[0];

        const byTmdb = await prisma.title.findFirst({
          where: { tmdbId: best.tmdbId, type: best.type },
          select: { id: true, title: true, type: true, releaseYear: true, seasons: true },
        });

        if (byTmdb) {
          titleRow = byTmdb;
          const parsedSeasons = titleRow.type === "TV_SERIES" ? parseStoredSeasons(titleRow.seasons) : [];
          const effectiveSeason =
            titleRow.type === "TV_SERIES" && parsedSeasons.length > 1 && seasonHint > 0 && parsedSeasons.some((s) => s.seasonNumber === seasonHint)
              ? seasonHint
              : 0;
          if (liveTitleSeasonSet.has(`${titleRow.id}:${effectiveSeason}`)) {
            skippedAlreadyReviewed += 1;
            console.log(`  · [ALREADY REVIEWED TMDB] ${titleRow.title} (S${effectiveSeason}) <- ${slugKey}`);
            continue;
          }
          matchedExisting += 1;
          console.log(`  = [EXISTING TMDB | CC:${rating.convertedScore}] ${titleRow.title} (${titleRow.releaseYear})`);
        } else if (DRY_RUN) {
          newTitlesCreated += 1;
          console.log(`  + [DRY-RUN CREATE | CC:${rating.convertedScore}] ${best.title} (${best.type}, ${best.releaseYear})`);
          continue;
        } else {
          const details = await getTmdbFullDetails(best.tmdbId, best.type);
          tmdbCalls += 1;
          mdblistCalls += 1;
          await delay(140);

          if (!details.posterUrl || !details.intro || details.intro.trim().length < 20) {
            skippedNoMatch += 1;
            unmatchedLog.push(`${details.title} (missing poster/intro)`);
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
              skippedNoMatch += 1;
              unmatchedLog.push(`${details.title} (no platform scores)`);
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
                digitalReleaseDate: details.digitalReleaseDate ? new Date(`${details.digitalReleaseDate}T00:00:00Z`) : null,
                seasons: calibratedSeasons.length > 0 ? (calibratedSeasons as unknown as object) : undefined,
                budget: details.budget !== null ? BigInt(Math.round(details.budget)) : null,
                revenue: details.revenue !== null ? BigInt(Math.round(details.revenue)) : null,
                genres: details.genres,
                castMembers: details.castMembers,
                castDetails: details.castDetails.length > 0 ? (details.castDetails as unknown as object) : undefined,
                intro: details.intro,
                posterUrl: details.posterUrl,
                backdropUrl: details.backdropUrl,
                trailerKey: details.trailerKey,
                watchProviders: details.watchProviders.length > 0 ? (details.watchProviders as unknown as object) : undefined,
                isFeatured: false,
                isUpcoming,
                isPersonalReview: false,
                foundersCutScore: finalScore,
                foundersCutReview: null,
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
              console.log(`  + [COMING SOON | CC:${rating.convertedScore}] ${created.title} (${relIso ?? "TBA"})`);
            } else {
              newTitlesCreated += 1;
              console.log(`  + [NEW FC:${finalScore} | CC:${rating.convertedScore}] ${created.title} (${created.type}, ${relIso})`);
            }
          }
        }
      } catch (err) {
        skippedNoMatch += 1;
        unmatchedLog.push(`${cleanTitle} (err: ${err instanceof Error ? err.message : String(err)})`);
        continue;
      }
    }

    if (!titleRow || DRY_RUN) continue;

    const parsedSeasons = titleRow.type === "TV_SERIES" ? parseStoredSeasons(titleRow.seasons) : [];
    const effectiveSeason =
      titleRow.type === "TV_SERIES" && parsedSeasons.length > 1 && seasonHint > 0 && parsedSeasons.some((s) => s.seasonNumber === seasonHint)
        ? seasonHint
        : 0;

    if (liveTitleSeasonSet.has(`${titleRow.id}:${effectiveSeason}`)) {
      skippedAlreadyReviewed += 1;
      continue;
    }

    await prisma.roomReview.create({
      data: {
        titleId: titleRow.id,
        userId: liz.id,
        seasonNumber: effectiveSeason,
        score: rating.convertedScore,
        comment: excerpt ? excerpt.slice(0, 360) : null,
        externalReviewUrl: post.link,
      },
    });
    liveTitleSeasonSet.add(`${titleRow.id}:${effectiveSeason}`);
    reviewsCreated += 1;
    touchedTitleIds.add(titleRow.id);
  }

  if (!DRY_RUN) {
    for (const tid of touchedTitleIds) {
      await recalculateTitleScores(tid);
    }
  }

  const afterTitles = await prisma.title.count();
  const afterReviews = await prisma.roomReview.count({ where: { userId: liz.id } });

  console.log(
    `\n=== COSMIC CIRCUS COMPLETE ARCHIVE SUMMARY ===\n` +
      `  = Matched existing DB titles: ${matchedExisting}\n` +
      `  + New live titles created:    ${newTitlesCreated}\n` +
      `  + New upcoming titles added:  ${newUpcomingCreated}\n` +
      `  ★ New Cosmic Circus reviews:  ${reviewsCreated}\n` +
      `  · Already reviewed (spoiler/dup): ${skippedAlreadyReviewed}\n` +
      `  × Skipped non-film/trilogy:   ${skippedOverride}\n` +
      `  ? Unmatched / no score:       ${skippedNoMatch}\n` +
      `  ⏳ Queued for tomorrow:       ${queuedForTomorrow}\n` +
      `  API usage -> TMDB: ~${tmdbCalls} | MDBList: ~${mdblistCalls} | Gemini: 0\n` +
      `  Totals -> DB Titles: ${beforeTitles} -> ${afterTitles} | Cosmic Circus live reviews: ${beforeReviews} -> ${afterReviews}\n`
  );
  if (unmatchedLog.length > 0) {
    console.log("Unmatched details:");
    for (const u of unmatchedLog) console.log("  -", u);
  }
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
