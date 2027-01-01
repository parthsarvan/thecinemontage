import { UPCOMING_VERDICT, type PublicTitleDTO } from "./serializers";
import { getVerdict } from "./scoring";

const DAY_MS = 24 * 60 * 60 * 1000;

export function getReleaseTimestamp(title: PublicTitleDTO): number {
  if (title.releaseDate) {
    const parsed = Date.parse(`${title.releaseDate}T00:00:00Z`);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return Date.UTC(title.releaseYear, 0, 1);
}

function hasWrittenFoundersReview(title: PublicTitleDTO): boolean {
  return Boolean(title.foundersCutReview && title.foundersCutReview.trim().length > 0);
}

function getCreatedTimestamp(title: PublicTitleDTO): number {
  const parsed = Date.parse(title.createdAt);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function sortByNewestThenStars(a: PublicTitleDTO, b: PublicTitleDTO): number {
  // 1. Newest calendar release date first
  const dateDiff = getReleaseTimestamp(b) - getReleaseTimestamp(a);
  if (dateDiff !== 0) return dateDiff;
  // 2. On the same release date, titles with a full written Founder's Cut review rank first
  const reviewDiff =
    Number(hasWrittenFoundersReview(b)) - Number(hasWrittenFoundersReview(a));
  if (reviewDiff !== 0) return reviewDiff;
  // 3. Then highest Founder's Cut score
  const scoreDiff = b.foundersCutScore - a.foundersCutScore;
  if (Math.abs(scoreDiff) > 1e-6) return scoreDiff;
  // 4. Deterministic fallback: newest published entry first
  return getCreatedTimestamp(b) - getCreatedTimestamp(a);
}

function sortByStarsThenNewest(a: PublicTitleDTO, b: PublicTitleDTO): number {
  // 1. Highest Founder's Cut score first
  const scoreDiff = b.foundersCutScore - a.foundersCutScore;
  if (Math.abs(scoreDiff) > 1e-6) return scoreDiff;
  // 2. Same score -> newest release date first
  const dateDiff = getReleaseTimestamp(b) - getReleaseTimestamp(a);
  if (dateDiff !== 0) return dateDiff;
  // 3. Tie-breaker -> highest Room score
  return (b.roomScore ?? -1) - (a.roomScore ?? -1);
}

function sortByCriticStarsThenNewest(a: PublicTitleDTO, b: PublicTitleDTO): number {
  // 1. Highest Approved Critics score first
  const criticDiff = (b.criticScore ?? -1) - (a.criticScore ?? -1);
  if (Math.abs(criticDiff) > 1e-6) return criticDiff;
  // 2. Same score -> more critic reviews first
  const countDiff = (b.criticReviewCount ?? 0) - (a.criticReviewCount ?? 0);
  if (countDiff !== 0) return countDiff;
  // 3. Same count -> newest release date first
  const dateDiff = getReleaseTimestamp(b) - getReleaseTimestamp(a);
  if (dateDiff !== 0) return dateDiff;
  // 4. Tie-breaker -> highest Founder's Cut score
  return b.foundersCutScore - a.foundersCutScore;
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface HomeFeed {
  heroTitles: PublicTitleDTO[];
  inTheatersTitles: PublicTitleDTO[];
  inTheatersTotalCount: number;
  upcomingTitles: PublicTitleDTO[];
  upcoming60DayCount: number;
  latestTitles: PublicTitleDTO[];
  latest30DayCount: number;
  criticMustWatchPicks: PublicTitleDTO[];
  criticBigScreenPicks: PublicTitleDTO[];
  criticWeekendPicks: PublicTitleDTO[];
  premiumRecentTitles: PublicTitleDTO[];
  premium60DayCount: number;
  topRatedTitles: PublicTitleDTO[];
  bigScreenPicks: PublicTitleDTO[];
  flexPicks: PublicTitleDTO[];
  homeOnlyPicks: PublicTitleDTO[];
  skipPicks: PublicTitleDTO[];
  movies: PublicTitleDTO[];
  tvSeries: PublicTitleDTO[];
  couchAndWeekend: PublicTitleDTO[];
}

/**
 * Option B (TMDB `/movie/now_playing` synced `inTheaters` flag) with a strict Option A fallback
 * for wide theatrical releases that drop off TMDB's top pages (requires real box-office revenue > 0
 * within 60 days, or an opening-10-day studio release with budget >= $1M and no digital release yet).
 * Excludes stale releases (> 60 days), streaming releases, Rent-only VOD, and $0-revenue micro-indies.
 */
export function isMovieInTheatersNow(
  title: PublicTitleDTO,
  now: Date = new Date()
): boolean {
  if (title.type !== "MOVIE" || title.isUpcoming) return false;

  const ageDays = (now.getTime() - getReleaseTimestamp(title)) / DAY_MS;
  // Cap wide theatrical runs at 60 days so finished releases drop off cleanly
  if (ageDays > 60) return false;

  const providers = title.watchProviders ?? [];
  const hasStreamProvider = providers.some((p) => p.type === "STREAM");
  // Any movie already streaming on Netflix, Prime Video, Disney+, Max, etc. is NOT a theater-only ticket pick
  if (hasStreamProvider) return false;

  const hasTheaterProvider = providers.some((p) => p.type === "THEATER");
  const hasRentProvider = providers.some((p) => p.type === "RENT");
  // Exclude VOD-only releases that are already on Prime/YouTube/Apple Rent with no THEATER tag
  if (hasRentProvider && !hasTheaterProvider) return false;

  // Option B: Confirmed active theatrical run from TMDB now_playing
  if (title.inTheaters) {
    return true;
  }

  // Option A fallback: Require real theatrical proof so $0-revenue YouTube/micro-indies
  // never sneak into cinemas when TMDB has no OTT providers yet:
  // 1. Real box-office revenue (> $0) within the 60-day theatrical window, OR
  // 2. Opening-week studio release (<= 10 days old, budget >= $1M, no digital release yet).
  if (ageDays < -7) return false;
  if (!hasTheaterProvider || hasRentProvider) return false;

  const revenue = typeof title.revenue === "number" ? title.revenue : 0;
  if (revenue > 0) {
    return true;
  }

  const todayIso = now.toISOString().slice(0, 10);
  const digitalAlreadyOut = Boolean(
    title.digitalReleaseDate && title.digitalReleaseDate <= todayIso
  );
  const budget = typeof title.budget === "number" ? title.budget : 0;
  return ageDays <= 10 && !digitalAlreadyOut && budget >= 1_000_000;
}

const INDIAN_THEATRICAL_LANGUAGES = new Set([
  "hindi",
  "telugu",
  "tamil",
  "malayalam",
  "kannada",
  "marathi",
  "punjabi",
  "bengali",
  "gujarati",
  "odia",
  "assamese",
]);

/**
 * Region-specific theatrical freshness check:
 * - Wide / domestic releases: up to 60 days (via `isMovieInTheatersNow`)
 * - Non-English diaspora/limited releases in US or UK (`US` / `GB`): 14-day window,
 *   because limited regional screenings in US/UK typically wrap after 1–2 weekends
 *   while remaining active longer in their home markets (e.g. India).
 * - Opening-week fallback when TMDB's regional `now_playing` hasn't populated yet (`[]`):
 *   Indian-language releases fall back to `IN` only; English releases fall back to `US`/`GB`.
 */
export function isMovieInTheatersForRegion(
  title: PublicTitleDTO,
  region: "US" | "IN" | "GB" | "GLOBAL",
  now: Date = new Date()
): boolean {
  if (!isMovieInTheatersNow(title, now)) return false;
  if (region === "GLOBAL") return true;

  const lang = title.language.trim().toLowerCase();
  const regions = title.nowPlayingRegions ?? [];

  if (regions.length === 0) {
    if (INDIAN_THEATRICAL_LANGUAGES.has(lang)) {
      return region === "IN";
    }
    if (lang === "english") {
      return region === "US" || region === "GB";
    }
    return false;
  }

  if (!regions.includes(region)) return false;

  if (region === "US" || region === "GB") {
    if (lang !== "english") {
      const ageDays = (now.getTime() - getReleaseTimestamp(title)) / DAY_MS;
      if (ageDays > 14) return false;
    }
  }

  return true;
}

/**
 * Returns watch providers with stale "In Theaters" pills stripped out once a released
 * movie has left cinemas, so cards & title pages immediately surface its real OTT/Rent platforms.
 */
export function getDisplayWatchProviders(
  title: PublicTitleDTO,
  now: Date = new Date()
) {
  const providers = title.watchProviders ?? [];
  if (title.isUpcoming || title.type !== "MOVIE") return providers;
  if (isMovieInTheatersNow(title, now)) return providers;
  return providers.filter((p) => p.type !== "THEATER");
}

/**
 * Sorts Coming Soon titles so ALL Approved Critic-rated upcoming titles
 * (early press / festival screenings) always float to the front,
 * ordered soonest release date first (undated after dated), followed by
 * all other upcoming titles ordered soonest release date first.
 */
export function sortUpcomingCriticsFirst(
  a: PublicTitleDTO,
  b: PublicTitleDTO
): number {
  const aHasCritic = (a.criticReviewCount ?? 0) > 0 ? 1 : 0;
  const bHasCritic = (b.criticReviewCount ?? 0) > 0 ? 1 : 0;
  if (aHasCritic !== bHasCritic) return bHasCritic - aHasCritic;

  const aHasDate = Boolean(a.releaseDate) ? 1 : 0;
  const bHasDate = Boolean(b.releaseDate) ? 1 : 0;
  if (aHasDate !== bHasDate) return bHasDate - aHasDate;

  const dateDiff = getReleaseTimestamp(a) - getReleaseTimestamp(b);
  if (dateDiff !== 0) return dateDiff;

  const criticCountDiff = (b.criticReviewCount ?? 0) - (a.criticReviewCount ?? 0);
  if (criticCountDiff !== 0) return criticCountDiff;

  return (b.notifyCount ?? 0) - (a.notifyCount ?? 0);
}

/**
 * Computes the curated Home / Movies / TV Series Feed:
 * 1. Hero Spotlight: 4.0-5.0 standouts from the last 14 days (+ manual isFeatured),
 *    cascading cleanly to 30d -> 60d -> all-time 4.0+ only if fewer than 5 exist.
 * 2. Latest: Released in the last 30 days (newest -> oldest), up to 30 tiles.
 * 3. Coming Soon: All critic-rated upcoming titles first, then next 60 days (soonest first, including returning TV seasons), up to 30 tiles.
 * 4. Five non-overlapping All-Time Verdict Tiers (20 tiles each):
 *    4.0-5.0, 3.5-3.7, 3.0-3.3, 2.0-2.7, and 0-1.7 Hard Passes (newest -> lowest).
 * Legacy fields (premiumRecentTitles, movies, tvSeries, couchAndWeekend) are preserved
 * for 100% backward compatibility with live iOS/Android/visionOS v1.6.0 apps.
 */
export function buildHomeFeed(
  titles: PublicTitleDTO[],
  now: Date = new Date()
): HomeFeed {
  const nowMs = now.getTime();
  const maxAllowedFutureMs = nowMs + 7 * DAY_MS; // allow opening-week releases, exclude far-future placeholders
  const fourteenDaysAgoMs = nowMs - 14 * DAY_MS;
  const thirtyDaysAgoMs = nowMs - 30 * DAY_MS;
  const sixtyDaysAgoMs = nowMs - 60 * DAY_MS;

  // Strictly separate Upcoming (unreviewed future releases) from scored titles
  // so scored rows never display unreviewed titles as 0.0.
  // Also surface returning TV Series whose next season premieres within the next 60 days
  // (e.g. "S2 · 3 Body Problem") right inside Coming Soon across Web, iOS, Android & visionOS!
  const todayIso = now.toISOString().slice(0, 10);
  const sixtyDaysAheadIso = new Date(nowMs + 60 * DAY_MS).toISOString().slice(0, 10);

  const pureUpcoming = titles.filter((t) => t.isUpcoming);
  const scoredTitles = titles.filter((t) => !t.isUpcoming);

  const returningSeasonUpcoming: PublicTitleDTO[] = [];
  for (const t of scoredTitles) {
    if (t.type !== "TV_SERIES" || !t.seasons || t.seasons.length === 0) continue;
    const nextSeason = [...t.seasons]
      .filter(
        (s) =>
          typeof s.airDate === "string" &&
          s.airDate > todayIso &&
          s.airDate <= sixtyDaysAheadIso
      )
      .sort((a, b) => (a.airDate || "").localeCompare(b.airDate || ""))[0];
    if (!nextSeason || !nextSeason.airDate) continue;

    const seasonCriticCount = nextSeason.criticReviewCount ?? 0;
    const seasonCriticScore =
      typeof nextSeason.criticScore === "number" && seasonCriticCount > 0
        ? nextSeason.criticScore
        : null;

    returningSeasonUpcoming.push({
      ...t,
      title: `S${nextSeason.seasonNumber} · ${t.title}`,
      releaseDate: nextSeason.airDate,
      releaseYear: Number(nextSeason.airDate.slice(0, 4)) || t.releaseYear,
      posterUrl: nextSeason.posterUrl || t.posterUrl,
      isUpcoming: true,
      hasFoundersCut: false,
      foundersCutScore: 0,
      foundersCutVerdict: UPCOMING_VERDICT,
      foundersCutReview: null,
      criticScore: seasonCriticScore,
      criticVerdict:
        seasonCriticScore !== null
          ? getVerdict(seasonCriticScore, "TV_SERIES")
          : null,
      criticReviewCount: seasonCriticScore !== null ? seasonCriticCount : 0,
      roomScore: null,
      roomVerdict: null,
      roomReviewCount: 0,
    });
  }

  // Coming Soon: float ALL Approved Critic-rated upcoming titles to the very front
  // (including early festival/press screenings >60 days out), then fill with next 60 days
  // (soonest first), up to 30 tiles. Pad gently up to 12 only if fewer than 6 exist.
  const allFutureUpcoming = [...pureUpcoming, ...returningSeasonUpcoming]
    .filter((t) => !t.releaseDate || t.releaseDate >= todayIso)
    .sort(sortUpcomingCriticsFirst);

  const criticRatedUpcoming = allFutureUpcoming.filter(
    (t) => (t.criticReviewCount ?? 0) > 0
  );
  const criticRatedKeys = new Set(
    criticRatedUpcoming.map((t) => `${t.id}-${t.title}`)
  );

  const upcomingNext60NonCritic = allFutureUpcoming.filter(
    (t) =>
      !criticRatedKeys.has(`${t.id}-${t.title}`) &&
      Boolean(t.releaseDate) &&
      t.releaseDate! <= sixtyDaysAheadIso
  );
  const upcoming60DayCount = allFutureUpcoming.filter(
    (t) => Boolean(t.releaseDate) && t.releaseDate! <= sixtyDaysAheadIso
  ).length;

  const prioritizedUpcoming = [...criticRatedUpcoming, ...upcomingNext60NonCritic];
  let upcomingTitles: PublicTitleDTO[];
  if (prioritizedUpcoming.length >= 6) {
    upcomingTitles = prioritizedUpcoming.slice(0, 30);
  } else {
    const seenUpcoming = new Set(
      prioritizedUpcoming.map((t) => `${t.id}-${t.title}`)
    );
    const laterUpcoming = allFutureUpcoming.filter(
      (t) => !seenUpcoming.has(`${t.id}-${t.title}`)
    );
    upcomingTitles = [...prioritizedUpcoming, ...laterUpcoming].slice(0, 12);
  }

  // Released (or opening within 7 days) scored titles
  const released = scoredTitles.filter(
    (t) => getReleaseTimestamp(t) <= maxAllowedFutureMs
  );
  const pool = released.length > 0 ? released : scoredTitles;

  // 0. Movies Currently in Theaters (Top 2-row spotlight on Home & Movies; sorted Highest -> Lowest Founder's Cut!)
  const allInTheaters = pool
    .filter((t) => isMovieInTheatersNow(t, now))
    .sort(sortByStarsThenNewest);
  const inTheatersTitles = allInTheaters.slice(0, 60);
  const inTheatersIds = new Set(inTheatersTitles.map((t) => t.id));

  // Deduplicate ALL lower showcase rows against Movies in Theaters so cinema titles never repeat down the page
  const nonTheaterPool = pool.filter((t) => !inTheatersIds.has(t.id));

  // 1. Latest on theCineMontage (ALL released titles from last 30 days, strictly newest -> oldest regardless of score;
  // Home & Movies client-side dedupes ONLY against the exact visible cards in the user's selected region's Movies in Theaters grid!)
  const last30Days = pool
    .filter((t) => getReleaseTimestamp(t) >= thirtyDaysAgoMs)
    .sort(sortByNewestThenStars);

  const latestIds = new Set(last30Days.map((t) => t.id));
  const latestPadding = pool
    .filter((t) => !latestIds.has(t.id))
    .sort(sortByNewestThenStars);

  const latestTitles =
    last30Days.length >= 14
      ? last30Days.slice(0, 40)
      : [...last30Days, ...latestPadding].slice(0, 20);

  // 2. All-Time 4.0 - 5.0 Pool + 14d / 30d / 60d slices
  const allPremium = pool.filter(
    (t) => t.hasFoundersCut !== false && t.foundersCutScore >= 4
  );
  const premiumLast14 = allPremium
    .filter((t) => getReleaseTimestamp(t) >= fourteenDaysAgoMs)
    .sort(sortByNewestThenStars);
  const premiumLast30 = allPremium
    .filter((t) => getReleaseTimestamp(t) >= thirtyDaysAgoMs)
    .sort(sortByNewestThenStars);
  const premiumLast60 = allPremium
    .filter((t) => getReleaseTimestamp(t) >= sixtyDaysAgoMs)
    .sort(sortByNewestThenStars);

  // Backward-compatible 60-day premium row for existing v1.6.0 mobile/visionOS apps
  let premiumRecentTitles = premiumLast60;
  if (premiumLast60.length < 6) {
    const seen = new Set(premiumLast60.map((t) => t.id));
    const olderPremiumNewest = allPremium
      .filter((t) => !seen.has(t.id))
      .sort(sortByNewestThenStars);
    premiumRecentTitles = [...premiumLast60, ...olderPremiumNewest].slice(0, 12);
  } else {
    premiumRecentTitles = premiumLast60.slice(0, 14);
  }

  // 3. Featured Spotlight (Hero): Strictly 4.0 - 5.0 from last 14 days (+ manual isFeatured),
  // gracefully cascading to 30d -> 60d -> all-time 4.0+ only if fewer than 5 exist.
  const manualFeatured = pool
    .filter((t) => t.isFeatured)
    .sort(sortByNewestThenStars);

  const heroCandidateMap = new Map<string, PublicTitleDTO>();
  const addHeroCandidates = (list: PublicTitleDTO[], targetMin: number) => {
    for (const candidate of list) {
      if (heroCandidateMap.size >= 12) break;
      if (!heroCandidateMap.has(candidate.id)) {
        heroCandidateMap.set(candidate.id, candidate);
      }
      if (heroCandidateMap.size >= targetMin && list !== premiumLast14 && list !== manualFeatured) {
        break;
      }
    }
  };

  addHeroCandidates(manualFeatured, 5);
  addHeroCandidates(premiumLast14, 12);
  if (heroCandidateMap.size < 5) {
    addHeroCandidates(premiumLast30, 8);
  }
  if (heroCandidateMap.size < 5) {
    addHeroCandidates(premiumLast60, 8);
  }
  if (heroCandidateMap.size < 5) {
    addHeroCandidates([...allPremium].sort(sortByNewestThenStars), 8);
  }

  const allCandidates = Array.from(heroCandidateMap.values());
  const withBackdrop = allCandidates.filter((t) => Boolean(t.backdropUrl));
  const heroPool = withBackdrop.length >= 5 ? withBackdrop : allCandidates;
  const heroTitles = shuffleArray(heroPool).slice(0, 5);

  // 3b. Three Approved Critics' Choice Tiers (4.0-5.0, 3.5-3.7, 3.0-3.3 — 20 tiles each, deduped against In Theaters)
  const criticRatedPool = nonTheaterPool.filter((t) => t.criticScore !== null);

  const criticMustWatchPicks = criticRatedPool
    .filter((t) => (t.criticScore ?? 0) >= 4)
    .sort(sortByCriticStarsThenNewest)
    .slice(0, 20);

  const criticBigScreenPicks = criticRatedPool
    .filter((t) => (t.criticScore ?? 0) >= 3.5 && (t.criticScore ?? 0) <= 3.7)
    .sort(sortByCriticStarsThenNewest)
    .slice(0, 20);

  const criticWeekendPicks = criticRatedPool
    .filter((t) => (t.criticScore ?? 0) >= 3 && (t.criticScore ?? 0) <= 3.3)
    .sort(sortByCriticStarsThenNewest)
    .slice(0, 20);

  // 4. Five Non-Overlapping All-Time Verdict Tiers (20 tiles each, deduped against In Theaters, strictly titles with a Founder's Cut score)
  const foundersScoredPool = nonTheaterPool.filter(
    (t) => t.hasFoundersCut !== false
  );

  const topRatedTitles = foundersScoredPool
    .filter((t) => t.foundersCutScore >= 4)
    .sort(sortByStarsThenNewest)
    .slice(0, 20);

  const bigScreenPicks = foundersScoredPool
    .filter((t) => t.foundersCutScore >= 3.5 && t.foundersCutScore <= 3.7)
    .sort(sortByStarsThenNewest)
    .slice(0, 20);

  const flexPicks = foundersScoredPool
    .filter((t) => t.foundersCutScore >= 3 && t.foundersCutScore <= 3.3)
    .sort(sortByStarsThenNewest)
    .slice(0, 20);

  const homeOnlyPicks = foundersScoredPool
    .filter((t) => t.foundersCutScore >= 2 && t.foundersCutScore <= 2.7)
    .sort(sortByStarsThenNewest)
    .slice(0, 20);

  // Hard Passes / Leave It on the Shelf (0 - 1.7): Newest -> Lowest score
  const skipPicks = foundersScoredPool
    .filter((t) => t.foundersCutScore <= 1.7)
    .sort((a, b) => {
      const dateDiff = getReleaseTimestamp(b) - getReleaseTimestamp(a);
      if (dateDiff !== 0) return dateDiff;
      return a.foundersCutScore - b.foundersCutScore;
    })
    .slice(0, 20);

  // Legacy fields preserved for v1.6.0 mobile/visionOS apps
  const movies = pool
    .filter((t) => t.type === "MOVIE")
    .sort(sortByNewestThenStars)
    .slice(0, 16);

  const tvSeries = pool
    .filter((t) => t.type === "TV_SERIES")
    .sort(sortByNewestThenStars)
    .slice(0, 16);

  const couchAndWeekend = pool
    .filter(
      (t) =>
        t.hasFoundersCut !== false &&
        t.foundersCutScore >= 2 &&
        t.foundersCutScore <= 3.3
    )
    .sort(sortByStarsThenNewest)
    .slice(0, 16);

  return {
    heroTitles,
    inTheatersTitles,
    inTheatersTotalCount: allInTheaters.length,
    upcomingTitles,
    upcoming60DayCount,
    latestTitles,
    latest30DayCount: last30Days.length,
    criticMustWatchPicks,
    criticBigScreenPicks,
    criticWeekendPicks,
    premiumRecentTitles,
    premium60DayCount: premiumLast60.length,
    topRatedTitles,
    bigScreenPicks,
    flexPicks,
    homeOnlyPicks,
    skipPicks,
    movies,
    tvSeries,
    couchAndWeekend,
  };
}

/**
 * Ranks similar Movies / TV Series for the "More Like This" row on a title page.
 * Matches primarily by shared genres, with boosts for same media type, shared cast,
 * same language, and higher Founder's Cut score.
 */
export function findSimilarTitles(
  target: PublicTitleDTO,
  allTitles: PublicTitleDTO[],
  limit = 10
): PublicTitleDTO[] {
  const targetGenres = new Set(target.genres.map((g) => g.toLowerCase()));
  const targetCast = new Set(target.castMembers.map((c) => c.toLowerCase()));

  if (targetGenres.size === 0 && targetCast.size === 0) {
    return [];
  }

  const scored = allTitles
    .filter((candidate) => candidate.id !== target.id && !candidate.isUpcoming)
    .map((candidate) => {
      const sharedGenres = candidate.genres.filter((g) =>
        targetGenres.has(g.toLowerCase())
      ).length;
      const sharedCast = candidate.castMembers.filter((c) =>
        targetCast.has(c.toLowerCase())
      ).length;

      if (sharedGenres === 0 && sharedCast === 0) {
        return { candidate, relevance: 0 };
      }

      let relevance = sharedGenres * 3 + sharedCast * 2;
      if (candidate.type === target.type) relevance += 2;
      if (
        candidate.language.toLowerCase() === target.language.toLowerCase()
      ) {
        relevance += 1;
      }

      return { candidate, relevance };
    })
    .filter((item) => item.relevance > 0)
    .sort((a, b) => {
      if (b.relevance !== a.relevance) return b.relevance - a.relevance;
      if (
        Math.abs(b.candidate.foundersCutScore - a.candidate.foundersCutScore) >
        1e-6
      ) {
        return b.candidate.foundersCutScore - a.candidate.foundersCutScore;
      }
      return (
        getReleaseTimestamp(b.candidate) - getReleaseTimestamp(a.candidate)
      );
    });

  return scored.slice(0, limit).map((item) => item.candidate);
}
