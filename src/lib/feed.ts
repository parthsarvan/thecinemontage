import type { PublicTitleDTO } from "./serializers";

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
  const scoreDiff = b.foundersCutScore - a.foundersCutScore;
  if (Math.abs(scoreDiff) > 1e-6) return scoreDiff;
  const roomDiff = (b.roomScore ?? -1) - (a.roomScore ?? -1);
  if (Math.abs(roomDiff) > 1e-6) return roomDiff;
  return getReleaseTimestamp(b) - getReleaseTimestamp(a);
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
  upcomingTitles: PublicTitleDTO[];
  latestTitles: PublicTitleDTO[];
  latest30DayCount: number;
  premiumRecentTitles: PublicTitleDTO[];
  premium60DayCount: number;
  topRatedTitles: PublicTitleDTO[];
  bigScreenPicks: PublicTitleDTO[];
  flexPicks: PublicTitleDTO[];
  homeOnlyPicks: PublicTitleDTO[];
  movies: PublicTitleDTO[];
  tvSeries: PublicTitleDTO[];
  couchAndWeekend: PublicTitleDTO[];
}

/**
 * Computes the curated Netflix-style Home Feed:
 * 1. Hero Spotlight: Featured titles (newest first), padded with recent 4.0+ hits.
 * 2. Latest on theCineMontage: Released in last 30 days (newest -> oldest),
 *    padded cleanly with newest current-year releases so the row is never sparse.
 * 3. IMAX, Dolby & 4K Must-Watches: 4.0-5.0 titles from last 60 days (newest -> oldest),
 *    padded cleanly if fewer than 6 exist in the 60-day window.
 * 4. Star-based & Category rows: All-time 4.0-5.0 by stars, 3.5-3.7 Big Screen/Binge,
 *    Movies, TV Series, and 2.0-3.3 Couch & Weekend Watches.
 */
export function buildHomeFeed(
  titles: PublicTitleDTO[],
  now: Date = new Date()
): HomeFeed {
  const nowMs = now.getTime();
  const maxAllowedFutureMs = nowMs + 7 * DAY_MS; // allow opening-week releases, exclude far-future placeholders
  const thirtyDaysAgoMs = nowMs - 30 * DAY_MS;
  const sixtyDaysAgoMs = nowMs - 60 * DAY_MS;

  // Strictly separate Upcoming (unreviewed future releases) from scored titles
  // so scored rows never display unreviewed titles as 0.0.
  // Also surface returning TV Series whose next season premieres within the next 60 days
  // (e.g. "3 Body Problem — Season 2") right inside Coming Soon across Web, iOS & Android!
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

    returningSeasonUpcoming.push({
      ...t,
      title: `S${nextSeason.seasonNumber} · ${t.title}`,
      releaseDate: nextSeason.airDate,
      releaseYear: Number(nextSeason.airDate.slice(0, 4)) || t.releaseYear,
      posterUrl: nextSeason.posterUrl || t.posterUrl,
      isUpcoming: true,
    });
  }

  // Prioritize releases within the next 60 days (soonest first), keeping Returning Seasons prominent
  const upcomingCombined = [...pureUpcoming, ...returningSeasonUpcoming]
    .filter((t) => !t.releaseDate || t.releaseDate >= todayIso)
    .sort((a, b) => getReleaseTimestamp(a) - getReleaseTimestamp(b));
  const upcomingTitles = upcomingCombined.slice(0, 40);

  // Released (or opening within 7 days) scored titles
  const released = scoredTitles.filter(
    (t) => getReleaseTimestamp(t) <= maxAllowedFutureMs
  );
  const pool = released.length > 0 ? released : scoredTitles;

  // 1. Latest on theCineMontage (Last 30 days newest -> oldest, up to 30 cards; padded to 14 if quiet month)
  const last30Days = pool
    .filter((t) => getReleaseTimestamp(t) >= thirtyDaysAgoMs)
    .sort(sortByNewestThenStars);

  const latestIds = new Set(last30Days.map((t) => t.id));
  const latestPadding = pool
    .filter((t) => !latestIds.has(t.id))
    .sort(sortByNewestThenStars);

  const latestTitles =
    last30Days.length >= 14
      ? last30Days.slice(0, 30)
      : [...last30Days, ...latestPadding].slice(0, 14);

  // 2. IMAX, Dolby & 4K Must-Watches (4.0 - 5.0 from last 60 days, newest -> oldest)
  const allPremium = pool.filter((t) => t.foundersCutScore >= 4);
  const premiumLast60 = allPremium
    .filter((t) => getReleaseTimestamp(t) >= sixtyDaysAgoMs)
    .sort(sortByNewestThenStars);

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

  // 3. Top Rated by Stars (All 4.0 - 5.0 ranked highest stars -> newest)
  const topRatedTitles = [...allPremium].sort(sortByStarsThenNewest).slice(0, 16);

  // Hero Spotlight: Curated rotating showcase so every visit opens on a fresh standout
  // Combines manually featured titles, recent 4.0+ hits, worthy latest releases (>= 3.0),
  // and top-rated favorites (preferring titles with backdrop art), then shuffles 5 slides.
  const manualFeatured = pool
    .filter((t) => t.isFeatured)
    .sort(sortByNewestThenStars);
  const worthyLatest = latestTitles.filter((t) => t.foundersCutScore >= 3);

  const heroCandidateMap = new Map<string, PublicTitleDTO>();
  for (const candidate of [
    ...manualFeatured,
    ...premiumRecentTitles.slice(0, 10),
    ...worthyLatest.slice(0, 8),
    ...topRatedTitles.slice(0, 10),
  ]) {
    if (!heroCandidateMap.has(candidate.id)) {
      heroCandidateMap.set(candidate.id, candidate);
    }
    if (heroCandidateMap.size >= 16) break;
  }

  const allCandidates = Array.from(heroCandidateMap.values());
  const withBackdrop = allCandidates.filter((t) => Boolean(t.backdropUrl));
  const heroPool = withBackdrop.length >= 5 ? withBackdrop : allCandidates;
  const heroTitles = shuffleArray(heroPool).slice(0, 5);

  // 4. Big Screen & Big TV Picks (3.5 - 3.7 ranked highest stars -> newest)
  const bigScreenPicks = pool
    .filter((t) => t.foundersCutScore >= 3.5 && t.foundersCutScore <= 3.7)
    .sort(sortByStarsThenNewest)
    .slice(0, 16);

  // 5. Movies & TV Series (newest releases up front, tie-broken by stars)
  const movies = pool
    .filter((t) => t.type === "MOVIE")
    .sort(sortByNewestThenStars)
    .slice(0, 16);

  const tvSeries = pool
    .filter((t) => t.type === "TV_SERIES")
    .sort(sortByNewestThenStars)
    .slice(0, 16);

  // 6. Star-tier mid/lower rows: 3.0-3.3, 2.0-2.7, and combined 2.0-3.3
  const flexPicks = pool
    .filter((t) => t.foundersCutScore >= 3 && t.foundersCutScore <= 3.3)
    .sort(sortByStarsThenNewest)
    .slice(0, 16);

  const homeOnlyPicks = pool
    .filter((t) => t.foundersCutScore >= 2 && t.foundersCutScore <= 2.7)
    .sort(sortByStarsThenNewest)
    .slice(0, 16);

  const couchAndWeekend = pool
    .filter((t) => t.foundersCutScore >= 2 && t.foundersCutScore <= 3.3)
    .sort(sortByStarsThenNewest)
    .slice(0, 16);

  return {
    heroTitles,
    upcomingTitles,
    latestTitles,
    latest30DayCount: last30Days.length,
    premiumRecentTitles,
    premium60DayCount: premiumLast60.length,
    topRatedTitles,
    bigScreenPicks,
    flexPicks,
    homeOnlyPicks,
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
