import fs from "fs";
import path from "path";
import type { IndustryBucket } from "../src/lib/tmdb";
import type { MediaType } from "../src/lib/scoring";

// Load .env from project root without requiring external dotenv dependency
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

function parseArg(name: string, fallback: string): string {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length).trim() : fallback;
}

function parseIntArg(name: string, fallback: number): number {
  const raw = parseArg(name, String(fallback));
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const mode = parseArg("mode", "daily").toLowerCase(); // enrich | reviews | expand | daily
  const maxMdb = parseIntArg("max-mdb", 650); // Stay comfortably under 1,000/day free MDBList limit
  const maxGemini = parseIntArg("max-gemini", 45); // Safe Gemini Free Tier daily batch
  const maxImport = parseIntArg("max-import", 30); // Curated classics per Stage 2 nightly run
  const minYear = parseIntArg("min-year", 2000);
  const startExpandYear = parseIntArg("expand-from", 2019);

  const [
    { prisma },
    {
      discoverTmdbTitles,
      getTmdbFullDetails,
      searchTmdb,
    },
    { computeFoundersCutFromPlatforms, snapToSteppedScale },
    {
      calibrateSeasonsForSeries,
      isSeasonUpcoming,
      parseStoredSeasons,
    },
    {
      generateCineMontageReview,
      generateSeasonReviewsWithGemini,
      GeminiRateLimitError,
      isGeminiConfigured,
      syncVerdictLineInReview,
    },
    { slugifyTitle },
  ] = await Promise.all([
    import("../src/lib/prisma"),
    import("../src/lib/tmdb"),
    import("../src/lib/scoring"),
    import("../src/lib/seasons"),
    import("../src/lib/aiReview"),
    import("../src/lib/slug"),
  ]);

  let mdbUsed = 0;
  let geminiUsed = 0;
  let geminiRateLimited = false;

  console.log(
    `[${new Date().toISOString()}] Starting Free-Tier Backfill (mode=${mode}, maxMdb=${maxMdb}, maxGemini=${maxGemini}, maxImport=${maxImport}, floorYear=${minYear})`
  );

  // Helper: Generate unique slug safely
  async function generateUniqueSlug(title: string, releaseYear: number): Promise<string> {
    const base = slugifyTitle(title, releaseYear);
    let slug = base;
    let suffix = 2;
    while (await prisma.title.findUnique({ where: { slug }, select: { id: true } })) {
      slug = `${base}-${suffix}`;
      suffix += 1;
    }
    return slug;
  }

  // =========================================================================
  // STAGE 1A: Ensure Emily in Paris exists + Enrich existing catalog (MDBList + TMDB + TV Seasons)
  // =========================================================================
  if (mode === "enrich" || mode === "daily") {
    // 1. Ensure returning hit Emily in Paris is in catalog
    const existingEmily = await prisma.title.findFirst({
      where: { title: { contains: "Emily in Paris", mode: "insensitive" } },
      select: { id: true, slug: true },
    });
    if (!existingEmily && mdbUsed < maxMdb) {
      try {
        const hits = await searchTmdb("Emily in Paris", "TV_SERIES");
        const match =
          hits.find((h) => h.title.toLowerCase().includes("emily in paris")) ||
          hits[0];
        if (match) {
          const details = await getTmdbFullDetails(match.tmdbId, "TV_SERIES");
          mdbUsed += 1;
          const generated = computeFoundersCutFromPlatforms({
            imdbScore: details.imdbScore,
            rottenTomatoesScore: details.rottenTomatoesScore,
            metacriticScore: details.metacriticScore,
            letterboxdScore: details.letterboxdScore,
            traktScore: details.traktScore,
          });
          const score = generated
            ? generated.snappedScore
            : details.tmdbVoteAverage > 0
              ? snapToSteppedScale(details.tmdbVoteAverage / 2)
              : 3.3;

          const calibratedSeasons = calibrateSeasonsForSeries({
            incomingSeasons: details.seasons,
            seriesFoundersCutScore: score,
            seriesTmdbVoteAverage: details.tmdbVoteAverage,
            isSeriesUpcoming: false,
          });

          const slug = await generateUniqueSlug(details.title, details.releaseYear);
          await prisma.title.create({
            data: {
              slug,
              tmdbId: details.tmdbId,
              imdbId: details.imdbId,
              title: details.title,
              type: "TV_SERIES",
              releaseYear: details.releaseYear,
              releaseDate: details.releaseDate
                ? new Date(`${details.releaseDate}T00:00:00Z`)
                : null,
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
              genres: details.genres,
              castMembers: details.castMembers,
              castDetails: details.castDetails as unknown as object,
              intro: details.intro,
              posterUrl: details.posterUrl!,
              backdropUrl: details.backdropUrl,
              trailerKey: details.trailerKey,
              watchProviders: details.watchProviders as unknown as object,
              imdbScore: details.imdbScore,
              rottenTomatoesScore: details.rottenTomatoesScore,
              metacriticScore: details.metacriticScore,
              letterboxdScore: details.letterboxdScore,
              traktScore: details.traktScore,
              foundersCutScore: score,
              isUpcoming: false,
            },
          });
          console.log(
            `  + Imported Emily in Paris (${slug}) | ${calibratedSeasons.length} seasons | score=${score}`
          );
        }
      } catch (err) {
        console.warn("  ! Could not auto-import Emily in Paris:", err);
      }
    }

    // 2. Enrich existing titles missing MDBList scores, premium metadata, or TV seasons (newest -> oldest)
    const allExisting = await prisma.title.findMany({
      orderBy: [{ releaseDate: "desc" }, { releaseYear: "desc" }, { createdAt: "desc" }],
    });

    const needsEnrich = allExisting.filter((t) => {
      if (t.type === "TV_SERIES") {
        const seasons = parseStoredSeasons(t.seasons);
        if (seasons.length === 0) return true;
        // Also refresh if any aired non-upcoming single-season show is missing score
        if (
          !t.isUpcoming &&
          seasons.length === 1 &&
          t.foundersCutScore > 0 &&
          !seasons[0].score
        ) {
          return true;
        }
      }
      if (!t.directorOrCreator && !t.certification && !t.networkOrStudio) {
        return true;
      }
      if (
        !t.isUpcoming &&
        t.traktScore === null &&
        t.letterboxdScore === null &&
        t.imdbScore === null
      ) {
        return true;
      }
      return false;
    });

    console.log(
      `[Stage 1A] ${needsEnrich.length} existing titles need MDBList / metadata / season enrichment (cap=${maxMdb}).`
    );

    let enrichedCount = 0;
    for (const row of needsEnrich) {
      if (mdbUsed >= maxMdb) break;
      try {
        let tmdbId = row.tmdbId;
        const mediaType = row.type as MediaType;
        if (!tmdbId) {
          const hits = await searchTmdb(row.title, mediaType);
          const match =
            hits.find((h) => h.releaseYear === row.releaseYear) || hits[0];
          tmdbId = match?.tmdbId ?? null;
        }
        if (!tmdbId) continue;

        const details = await getTmdbFullDetails(tmdbId, mediaType);
        mdbUsed += 1;

        const nextImdb = details.imdbScore ?? row.imdbScore;
        const nextRt = details.rottenTomatoesScore ?? row.rottenTomatoesScore;
        const nextMeta = details.metacriticScore ?? row.metacriticScore;
        const nextLb = details.letterboxdScore ?? row.letterboxdScore;
        const nextTrakt = details.traktScore ?? row.traktScore;

        let nextScore = row.foundersCutScore;
        if (!row.isUpcoming && !row.isPersonalReview) {
          const recalc = computeFoundersCutFromPlatforms({
            imdbScore: nextImdb,
            rottenTomatoesScore: nextRt,
            metacriticScore: nextMeta,
            ignScore: row.ignScore,
            indianExpressScore: row.indianExpressScore,
            toiScore: row.toiScore,
            letterboxdScore: nextLb,
            justWatchScore: row.justWatchScore,
            traktScore: nextTrakt,
            bollywoodHungamaScore: row.bollywoodHungamaScore,
            moctaleScore: row.moctaleScore,
          });
          if (recalc) nextScore = recalc.snappedScore;
        }

        const calibratedSeasons =
          mediaType === "TV_SERIES" && details.seasons.length > 0
            ? calibrateSeasonsForSeries({
                incomingSeasons: details.seasons,
                existingSeasons: row.seasons,
                seriesFoundersCutScore: nextScore,
                seriesTmdbVoteAverage: details.tmdbVoteAverage,
                isSeriesUpcoming: row.isUpcoming,
              })
            : null;

        const syncedMainReview =
          !row.isPersonalReview &&
          row.foundersCutReview?.trim() &&
          Math.abs(nextScore - row.foundersCutScore) > 1e-6
            ? syncVerdictLineInReview(row.foundersCutReview, nextScore, mediaType)
            : undefined;

        await prisma.title.update({
          where: { id: row.id },
          data: {
            tmdbId,
            tagline: details.tagline ?? row.tagline,
            certification: details.certification ?? row.certification,
            directorOrCreator: details.directorOrCreator ?? row.directorOrCreator,
            networkOrStudio: details.networkOrStudio ?? row.networkOrStudio,
            digitalReleaseDate: details.digitalReleaseDate
              ? new Date(`${details.digitalReleaseDate}T00:00:00Z`)
              : row.digitalReleaseDate,
            ...(calibratedSeasons
              ? { seasons: calibratedSeasons as unknown as object }
              : {}),
            ...(details.castDetails.length > 0
              ? { castDetails: details.castDetails as unknown as object }
              : {}),
            imdbScore: nextImdb,
            rottenTomatoesScore: nextRt,
            metacriticScore: nextMeta,
            letterboxdScore: nextLb,
            traktScore: nextTrakt,
            foundersCutScore: nextScore,
            ...(syncedMainReview ? { foundersCutReview: syncedMainReview } : {}),
          },
        });

        enrichedCount += 1;
        if (enrichedCount % 25 === 0 || enrichedCount === needsEnrich.length) {
          console.log(
            `  [Stage 1A] Enriched ${enrichedCount}/${Math.min(needsEnrich.length, maxMdb)} (mdbUsed=${mdbUsed})`
          );
        }
        await delay(120);
      } catch (err) {
        console.warn(
          `  ! Enrich skipped for "${row.title}":`,
          err instanceof Error ? err.message : err
        );
      }
    }
    console.log(`[Stage 1A] Done: enriched ${enrichedCount} titles (mdbUsed=${mdbUsed}).`);
  }

  // =========================================================================
  // STAGE 1B: Unified Written Reviews (Movies + TV Series + TV Seasons), Newest -> Oldest
  // =========================================================================
  let pendingReviewsRemaining = 0;

  if ((mode === "reviews" || mode === "daily") && isGeminiConfigured()) {
    const liveTitles = await prisma.title.findMany({
      where: { isUpcoming: false, foundersCutScore: { gt: 0 } },
      orderBy: [{ releaseDate: "desc" }, { releaseYear: "desc" }, { createdAt: "desc" }],
    });

    // 1. Titles missing main Founder's Cut review (newest -> oldest)
    const missingMain = liveTitles.filter(
      (t) => !t.isPersonalReview && (!t.foundersCutReview || !t.foundersCutReview.trim())
    );

    // 2. TV Series whose aired seasons lack unified reviews (missing review OR missing "What Works:" section)
    const missingSeasonReviews = liveTitles.filter((t) => {
      if (t.type !== "TV_SERIES") return false;
      const seasons = parseStoredSeasons(t.seasons);
      if (seasons.length === 0) return false;
      return seasons.some(
        (s) =>
          !isSeasonUpcoming(s.airDate) &&
          !s.isPersonalReview &&
          (!s.review?.trim() || !/what\s+works\s*:/i.test(s.review))
      );
    });

    pendingReviewsRemaining = missingMain.length + missingSeasonReviews.length;
    console.log(
      `[Stage 1B] Pending reviews: ${missingMain.length} main titles + ${missingSeasonReviews.length} TV series season sets (cap=${maxGemini} Gemini calls).`
    );

    // Interleave slightly: do up to ~65% main reviews + ~35% TV season sets (always newest -> oldest!)
    let mainGenerated = 0;
    let seasonSetsGenerated = 0;

    // First generate season reviews for the newest TV series (up to 15 per run so TV shows shine fast!)
    const seasonQuota = Math.min(missingSeasonReviews.length, Math.max(10, Math.floor(maxGemini * 0.35)));
    for (const show of missingSeasonReviews.slice(0, seasonQuota)) {
      if (geminiUsed >= maxGemini || geminiRateLimited) break;
      const seasons = parseStoredSeasons(show.seasons);
      const airedAll = seasons.filter((s) => !isSeasonUpcoming(s.airDate));

      // Single aired season -> mirror the main Founder's Cut review directly (0 Gemini calls!)
      if (
        airedAll.length === 1 &&
        show.foundersCutReview?.trim() &&
        !airedAll[0].isPersonalReview
      ) {
        const mirroredSeasons = calibrateSeasonsForSeries({
          incomingSeasons: seasons,
          existingSeasons: seasons,
          seriesFoundersCutScore: show.foundersCutScore,
          seriesFoundersCutReview: show.foundersCutReview,
          isSeriesUpcoming: false,
        });
        await prisma.title.update({
          where: { id: show.id },
          data: { seasons: mirroredSeasons as unknown as object },
        });
        seasonSetsGenerated += 1;
        pendingReviewsRemaining = Math.max(0, pendingReviewsRemaining - 1);
        console.log(
          `  ✨ [Seasons] ${show.title} (${show.releaseYear}) -> mirrored Season 1 from Founder's Cut (0 Gemini calls)`
        );
        continue;
      }

      const targets = seasons.filter(
        (s) =>
          !isSeasonUpcoming(s.airDate) &&
          (s.episodeCount === null || s.episodeCount > 0) &&
          !s.isPersonalReview &&
          (!s.review?.trim() || !/what\s+works\s*:/i.test(s.review))
      );
      if (targets.length === 0) continue;

      try {
        const res = await generateSeasonReviewsWithGemini({
          title: show.title,
          releaseYear: show.releaseYear,
          language: show.language,
          genres: show.genres,
          castMembers: show.castMembers,
          networkOrStudio: show.networkOrStudio,
          intro: show.intro,
          seriesFoundersCutScore: show.foundersCutScore,
          tmdbId: show.tmdbId,
          seasons: targets.map((s) => ({
            seasonNumber: s.seasonNumber,
            name: s.name,
            episodeCount: s.episodeCount,
            airDate: s.airDate,
            overview: s.overview ?? null,
            score: s.score ?? null,
          })),
        });
        geminiUsed += Math.max(1, Math.ceil(targets.length / 8));

        const updatedSeasons = seasons.map((s) =>
          res.reviewsBySeason[s.seasonNumber]
            ? { ...s, review: res.reviewsBySeason[s.seasonNumber] }
            : s
        );

        await prisma.title.update({
          where: { id: show.id },
          data: { seasons: updatedSeasons as unknown as object },
        });
        seasonSetsGenerated += 1;
        pendingReviewsRemaining = Math.max(0, pendingReviewsRemaining - 1);
        console.log(
          `  ✨ [Seasons] ${show.title} (${show.releaseYear}, ${show.language}) -> ${res.generatedCount}/${targets.length} unified season reviews`
        );
        await delay(1200);
      } catch (err) {
        if (err instanceof GeminiRateLimitError) {
          console.warn("  ! Gemini daily rate limit hit — stopping cleanly until tomorrow.");
          geminiRateLimited = true;
          break;
        }
        console.warn(
          `  ! Season review skipped for "${show.title}":`,
          err instanceof Error ? err.message : err
        );
      }
    }

    // Next generate main written reviews (newest -> oldest) with remaining Gemini budget
    for (const row of missingMain) {
      if (geminiUsed >= maxGemini || geminiRateLimited) break;
      try {
        const providers = Array.isArray(row.watchProviders)
          ? (row.watchProviders as Array<{ name?: string }>)
              .map((p) => p.name ?? "")
              .filter(Boolean)
          : [];
        const res = await generateCineMontageReview({
          title: row.title,
          type: row.type as MediaType,
          releaseYear: row.releaseYear,
          language: row.language,
          runtime: row.runtime,
          genres: row.genres,
          castMembers: row.castMembers,
          intro: row.intro,
          foundersCutScore: row.foundersCutScore,
          tmdbId: row.tmdbId,
          watchProviderNames: providers,
        });
        geminiUsed += 1;

        await prisma.title.update({
          where: { id: row.id },
          data: { foundersCutReview: res.review },
        });
        mainGenerated += 1;
        pendingReviewsRemaining = Math.max(0, pendingReviewsRemaining - 1);
        console.log(
          `  ✨ [Review] ${row.title} (${row.releaseYear}, ${row.type}) -> ${row.foundersCutScore}/5`
        );
        await delay(1200);
      } catch (err) {
        if (err instanceof GeminiRateLimitError) {
          console.warn("  ! Gemini daily rate limit hit — stopping cleanly until tomorrow.");
          geminiRateLimited = true;
          break;
        }
        console.warn(
          `  ! Main review skipped for "${row.title}":`,
          err instanceof Error ? err.message : err
        );
      }
    }

    console.log(
      `[Stage 1B] Done: +${mainGenerated} main reviews, +${seasonSetsGenerated} TV season sets (geminiUsed=${geminiUsed}, remaining=${pendingReviewsRemaining}).`
    );
  }

  // =========================================================================
  // STAGE 2: Curated Classics Year-by-Year Expansion (2019 -> 2000!)
  // Automatically runs in --mode=expand OR in --mode=daily once Stage 1B is nearly complete!
  // =========================================================================
  const shouldRunStage2 =
    mode === "expand" || (mode === "daily" && pendingReviewsRemaining <= 5);

  if (shouldRunStage2 && mdbUsed < maxMdb && maxImport > 0) {
    // Per-year curated targets across Hollywood + Bollywood/Indian + Korean/Japanese
    const YEAR_SLOTS: Array<{
      type: MediaType;
      industry: IndustryBucket;
      target: number;
    }> = [
      { type: "MOVIE", industry: "HOLLYWOOD", target: 22 },
      { type: "MOVIE", industry: "BOLLYWOOD", target: 12 },
      { type: "MOVIE", industry: "OTHERS", target: 6 },
      { type: "TV_SERIES", industry: "HOLLYWOOD", target: 8 },
      { type: "TV_SERIES", industry: "BOLLYWOOD", target: 4 },
      { type: "TV_SERIES", industry: "OTHERS", target: 2 },
    ];
    const TARGET_PER_YEAR = YEAR_SLOTS.reduce((acc, s) => acc + s.target, 0); // 54 iconic titles/year

    let importedTotal = 0;

    for (
      let year = startExpandYear;
      year >= minYear && importedTotal < maxImport && mdbUsed < maxMdb;
      year--
    ) {
      const existingCount = await prisma.title.count({
        where: { releaseYear: year },
      });

      if (existingCount >= TARGET_PER_YEAR - 6) {
        continue; // Year already well-covered!
      }

      console.log(
        `[Stage 2] Expanding year ${year} (currently ${existingCount}/${TARGET_PER_YEAR} titles)...`
      );

      for (const slot of YEAR_SLOTS) {
        if (importedTotal >= maxImport || mdbUsed >= maxMdb) break;

        for (let page = 1; page <= 2 && importedTotal < maxImport && mdbUsed < maxMdb; page++) {
          const discovered = await discoverTmdbTitles({
            yearStart: year,
            yearEnd: year,
            type: slot.type,
            industry: slot.industry,
            page,
          });

          let addedInSlot = 0;
          for (const candidate of discovered.results) {
            if (
              addedInSlot >= slot.target ||
              importedTotal >= maxImport ||
              mdbUsed >= maxMdb
            ) {
              break;
            }

            const exists = await prisma.title.findFirst({
              where: { tmdbId: candidate.id, type: slot.type },
              select: { id: true },
            });
            if (exists) continue;

            try {
              const details = await getTmdbFullDetails(candidate.id, slot.type);
              mdbUsed += 1;
              if (!details.posterUrl || !details.intro) continue;

              // Check duplicate by imdbId too
              if (details.imdbId) {
                const imdbExists = await prisma.title.findUnique({
                  where: { imdbId: details.imdbId },
                  select: { id: true },
                });
                if (imdbExists) continue;
              }

              const generated = computeFoundersCutFromPlatforms({
                imdbScore: details.imdbScore,
                rottenTomatoesScore: details.rottenTomatoesScore,
                metacriticScore: details.metacriticScore,
                letterboxdScore: details.letterboxdScore,
                traktScore: details.traktScore,
              });

              const score = generated
                ? generated.snappedScore
                : details.tmdbVoteAverage > 0
                  ? snapToSteppedScale(details.tmdbVoteAverage / 2)
                  : null;
              if (score === null) continue;

              // Generate unified written review if Gemini budget remains
              let mainReview: string | null = null;
              if (isGeminiConfigured() && geminiUsed < maxGemini && !geminiRateLimited) {
                try {
                  const rev = await generateCineMontageReview({
                    title: details.title,
                    type: slot.type,
                    releaseYear: details.releaseYear,
                    language: details.language,
                    runtime: details.runtime,
                    genres: details.genres,
                    castMembers: details.castMembers,
                    intro: details.intro,
                    foundersCutScore: score,
                    tmdbId: details.tmdbId,
                    watchProviderNames: details.watchProviders.map((p) => p.name),
                  });
                  mainReview = rev.review;
                  geminiUsed += 1;
                } catch (err) {
                  if (err instanceof GeminiRateLimitError) {
                    geminiRateLimited = true;
                  }
                }
              }

              let calibratedSeasons =
                slot.type === "TV_SERIES" && details.seasons.length > 0
                  ? calibrateSeasonsForSeries({
                      incomingSeasons: details.seasons,
                      seriesFoundersCutScore: score,
                      seriesFoundersCutReview: mainReview,
                      seriesTmdbVoteAverage: details.tmdbVoteAverage,
                      isSeriesUpcoming: false,
                    })
                  : [];

              // For multi-season TV series (or if mainReview failed), generate per-season reviews
              if (
                slot.type === "TV_SERIES" &&
                calibratedSeasons.length > 0 &&
                isGeminiConfigured() &&
                geminiUsed < maxGemini &&
                !geminiRateLimited
              ) {
                const aired = calibratedSeasons.filter(
                  (s) => !isSeasonUpcoming(s.airDate) && !s.review?.trim()
                );
                if (aired.length > 0) {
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
                      seasons: aired.map((s) => ({
                        seasonNumber: s.seasonNumber,
                        name: s.name,
                        episodeCount: s.episodeCount,
                        airDate: s.airDate,
                        overview: s.overview ?? null,
                        score: s.score ?? null,
                      })),
                    });
                    geminiUsed += Math.max(1, Math.ceil(aired.length / 8));
                    calibratedSeasons = calibratedSeasons.map((s) =>
                      sRes.reviewsBySeason[s.seasonNumber]
                        ? { ...s, review: sRes.reviewsBySeason[s.seasonNumber] }
                        : s
                    );
                  } catch (err) {
                    if (err instanceof GeminiRateLimitError) {
                      geminiRateLimited = true;
                    }
                  }
                }
              }

              const slug = await generateUniqueSlug(
                details.title,
                details.releaseYear
              );

              await prisma.title.create({
                data: {
                  slug,
                  tmdbId: details.tmdbId,
                  imdbId: details.imdbId,
                  title: details.title,
                  type: slot.type,
                  releaseYear: details.releaseYear,
                  releaseDate: details.releaseDate
                    ? new Date(`${details.releaseDate}T00:00:00Z`)
                    : null,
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
                  budget:
                    details.budget !== null
                      ? BigInt(Math.round(details.budget))
                      : null,
                  revenue:
                    details.revenue !== null
                      ? BigInt(Math.round(details.revenue))
                      : null,
                  genres: details.genres,
                  castMembers: details.castMembers,
                  castDetails: details.castDetails as unknown as object,
                  intro: details.intro,
                  posterUrl: details.posterUrl,
                  backdropUrl: details.backdropUrl,
                  trailerKey: details.trailerKey,
                  watchProviders: details.watchProviders as unknown as object,
                  imdbScore: details.imdbScore,
                  rottenTomatoesScore: details.rottenTomatoesScore,
                  metacriticScore: details.metacriticScore,
                  letterboxdScore: details.letterboxdScore,
                  traktScore: details.traktScore,
                  foundersCutScore: score,
                  foundersCutReview: mainReview,
                  isUpcoming: false,
                },
              });

              addedInSlot += 1;
              importedTotal += 1;
              console.log(
                `  + [${year} ${slot.industry} ${slot.type}] ${details.title} -> ${score}/5${mainReview ? " + review" : ""}`
              );
              await delay(250);
            } catch (err) {
              console.warn(
                `  ! Stage 2 skipped candidate ${candidate.id}:`,
                err instanceof Error ? err.message : err
              );
            }
          }
        }
      }
    }

    console.log(
      `[Stage 2] Done: imported +${importedTotal} curated classics (mdbUsed=${mdbUsed}, geminiUsed=${geminiUsed}).`
    );
  }

  console.log(
    `[${new Date().toISOString()}] Backfill run complete. Total MDBList=${mdbUsed}/${maxMdb}, Gemini=${geminiUsed}/${maxGemini}.`
  );
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error("Backfill fatal error:", err);
  process.exit(1);
});
