import type { MediaType } from "./scoring";

const TMDB_API_BASE = "https://api.themoviedb.org/3";
const TMDB_POSTER_BASE = "https://image.tmdb.org/t/p/w500";
const TMDB_BACKDROP_BASE = "https://image.tmdb.org/t/p/w1280";
const TMDB_PROFILE_BASE = "https://image.tmdb.org/t/p/w185";

export type IndustryBucket = "ALL" | "HOLLYWOOD" | "BOLLYWOOD" | "OTHERS";

export const INDUSTRY_LANGUAGE_NAMES: Record<
  Exclude<IndustryBucket, "ALL">,
  string[]
> = {
  HOLLYWOOD: ["English"],
  BOLLYWOOD: ["Hindi", "Tamil", "Telugu", "Malayalam", "Kannada"],
  OTHERS: ["Korean", "Japanese"],
};

const BOLLYWOOD_LANG_CODES = new Set(["hi", "ta", "te", "ml", "kn"]);

const languageDisplay = new Intl.DisplayNames(["en"], { type: "language" });

function formatLanguage(code?: string | null): string {
  if (!code) return "English";
  try {
    return languageDisplay.of(code) || code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

function formatRuntime(minutes?: number | null): string | null {
  if (!minutes || minutes <= 0) return null;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function isTmdbConfigured(): boolean {
  return Boolean(
    process.env.TMDB_READ_ACCESS_TOKEN?.trim() || process.env.TMDB_API_KEY?.trim()
  );
}

export function isOmdbConfigured(): boolean {
  return Boolean(process.env.OMDB_API_KEY?.trim());
}

export function normalizeIndustryBucket(value?: string | null): IndustryBucket {
  const upper = String(value || "ALL").toUpperCase();
  if (upper === "HOLLYWOOD" || upper === "EN") return "HOLLYWOOD";
  if (
    upper === "BOLLYWOOD" ||
    upper === "HI" ||
    upper === "TA" ||
    upper === "TE" ||
    upper === "ML" ||
    upper === "KN" ||
    upper === "IN"
  ) {
    return "BOLLYWOOD";
  }
  if (upper === "OTHERS" || upper === "KO" || upper === "JA") return "OTHERS";
  return "ALL";
}

async function tmdbFetch<T>(
  endpoint: string,
  params: Record<string, string | number | undefined> = {}
): Promise<T> {
  const token = process.env.TMDB_READ_ACCESS_TOKEN?.trim();
  const apiKey = process.env.TMDB_API_KEY?.trim();

  if (!token && !apiKey) {
    throw new Error("TMDB API credentials are not configured in .env.");
  }

  const url = new URL(`${TMDB_API_BASE}${endpoint}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") {
      url.searchParams.set(k, String(v));
    }
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  } else if (apiKey) {
    url.searchParams.set("api_key", apiKey);
  }

  const res = await fetch(url.toString(), {
    headers,
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`TMDB request failed (${res.status}): ${errText.slice(0, 200)}`);
  }

  return (await res.json()) as T;
}

export interface OmdbRatings {
  imdbScore: number | null;
  rottenTomatoesScore: number | null;
  metacriticScore: number | null;
}

export async function fetchOmdbRatings(imdbId: string): Promise<OmdbRatings> {
  const omdbKey = process.env.OMDB_API_KEY?.trim();
  if (!omdbKey || !imdbId) {
    return { imdbScore: null, rottenTomatoesScore: null, metacriticScore: null };
  }

  try {
    const url = `https://www.omdbapi.com/?i=${encodeURIComponent(imdbId)}&apikey=${encodeURIComponent(omdbKey)}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) {
      return { imdbScore: null, rottenTomatoesScore: null, metacriticScore: null };
    }

    const data = (await res.json()) as {
      Response?: string;
      imdbRating?: string;
      Metascore?: string;
      Ratings?: Array<{ Source: string; Value: string }>;
    };

    if (data.Response === "False") {
      return { imdbScore: null, rottenTomatoesScore: null, metacriticScore: null };
    }

    let imdbScore: number | null = null;
    if (data.imdbRating && data.imdbRating !== "N/A") {
      const parsed = Number(data.imdbRating);
      if (!Number.isNaN(parsed) && parsed > 0) {
        imdbScore = Math.min(10, Math.max(0, parsed));
      }
    }

    let rottenTomatoesScore: number | null = null;
    const rtEntry = data.Ratings?.find(
      (r) => r.Source === "Rotten Tomatoes" && r.Value?.endsWith("%")
    );
    if (rtEntry) {
      const parsed = Number(rtEntry.Value.replace("%", ""));
      if (!Number.isNaN(parsed)) {
        rottenTomatoesScore = Math.min(100, Math.max(0, parsed));
      }
    }

    let metacriticScore: number | null = null;
    if (data.Metascore && data.Metascore !== "N/A") {
      const parsed = Number(data.Metascore);
      if (!Number.isNaN(parsed) && parsed > 0) {
        metacriticScore = Math.min(100, Math.max(0, parsed));
      }
    }

    return { imdbScore, rottenTomatoesScore, metacriticScore };
  } catch {
    return { imdbScore: null, rottenTomatoesScore: null, metacriticScore: null };
  }
}

export interface TmdbSearchHit {
  tmdbId: number;
  title: string;
  type: MediaType;
  releaseYear: number | null;
  posterUrl: string | null;
  overview: string;
  voteAverage: number;
  language: string;
  originalLanguageCode: string;
}

export async function searchTmdb(
  query: string,
  type: MediaType
): Promise<TmdbSearchHit[]> {
  const endpoint = type === "TV_SERIES" ? "/search/tv" : "/search/movie";
  const data = await tmdbFetch<{
    results: Array<{
      id: number;
      title?: string;
      name?: string;
      release_date?: string;
      first_air_date?: string;
      poster_path?: string | null;
      overview?: string;
      vote_average?: number;
      original_language?: string;
    }>;
  }>(endpoint, {
    query,
    include_adult: "false",
    language: "en-US",
    page: 1,
  });

  return (data.results ?? []).slice(0, 10).map((item) => {
    const rawDate = type === "TV_SERIES" ? item.first_air_date : item.release_date;
    const year = rawDate ? Number(rawDate.slice(0, 4)) : null;
    return {
      tmdbId: item.id,
      title: (type === "TV_SERIES" ? item.name : item.title) || "Untitled",
      type,
      releaseYear: year && !Number.isNaN(year) ? year : null,
      posterUrl: item.poster_path ? `${TMDB_POSTER_BASE}${item.poster_path}` : null,
      overview: item.overview || "",
      voteAverage: Number((item.vote_average ?? 0).toFixed(1)),
      language: formatLanguage(item.original_language),
      originalLanguageCode: item.original_language || "en",
    };
  });
}

export interface CastDetailItem {
  name: string;
  character: string | null;
  profileUrl: string | null;
}

export interface TmdbFullDetails {
  tmdbId: number;
  imdbId: string | null;
  title: string;
  type: MediaType;
  releaseYear: number;
  releaseDate: string | null;
  runtime: string | null;
  status: string | null;
  language: string;
  originalLanguageCode: string;
  budget: number | null;
  revenue: number | null;
  genres: string[];
  castMembers: string[];
  castDetails: CastDetailItem[];
  intro: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  tmdbVoteAverage: number;
  tmdbVoteCount: number;
  imdbScore: number | null;
  rottenTomatoesScore: number | null;
  metacriticScore: number | null;
}

export async function getTmdbFullDetails(
  tmdbId: number,
  type: MediaType,
  options?: { skipOmdb?: boolean }
): Promise<TmdbFullDetails> {
  const endpoint = type === "TV_SERIES" ? `/tv/${tmdbId}` : `/movie/${tmdbId}`;
  const data = await tmdbFetch<{
    id: number;
    title?: string;
    name?: string;
    release_date?: string;
    first_air_date?: string;
    runtime?: number | null;
    number_of_seasons?: number | null;
    status?: string | null;
    budget?: number | null;
    revenue?: number | null;
    original_language?: string;
    genres?: Array<{ id: number; name: string }>;
    overview?: string;
    poster_path?: string | null;
    backdrop_path?: string | null;
    vote_average?: number;
    vote_count?: number;
    imdb_id?: string | null;
    external_ids?: { imdb_id?: string | null };
    credits?: {
      cast?: Array<{
        name: string;
        character?: string | null;
        profile_path?: string | null;
      }>;
    };
  }>(endpoint, {
    append_to_response: "credits,external_ids",
    language: "en-US",
  });

  const rawDate = type === "TV_SERIES" ? data.first_air_date : data.release_date;
  const parsedDate =
    rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null;
  const releaseYear =
    rawDate && !Number.isNaN(Number(rawDate.slice(0, 4)))
      ? Number(rawDate.slice(0, 4))
      : new Date().getFullYear();

  const runtime =
    type === "TV_SERIES"
      ? data.number_of_seasons
        ? `${data.number_of_seasons} ${data.number_of_seasons === 1 ? "Season" : "Seasons"}`
        : null
      : formatRuntime(data.runtime);

  const imdbId = data.imdb_id || data.external_ids?.imdb_id || null;
  const omdb =
    !options?.skipOmdb && imdbId
      ? await fetchOmdbRatings(imdbId)
      : { imdbScore: null, rottenTomatoesScore: null, metacriticScore: null };

  const castDetails: CastDetailItem[] = (data.credits?.cast ?? [])
    .slice(0, 12)
    .map((c) => ({
      name: c.name,
      character: c.character?.trim() || null,
      profileUrl: c.profile_path ? `${TMDB_PROFILE_BASE}${c.profile_path}` : null,
    }));

  const budget =
    typeof data.budget === "number" && data.budget > 0 ? data.budget : null;
  const revenue =
    typeof data.revenue === "number" && data.revenue > 0 ? data.revenue : null;

  return {
    tmdbId: data.id,
    imdbId,
    title: (type === "TV_SERIES" ? data.name : data.title) || "Untitled",
    type,
    releaseYear,
    releaseDate: parsedDate,
    runtime,
    status: data.status?.trim() || null,
    language: formatLanguage(data.original_language),
    originalLanguageCode: data.original_language || "en",
    budget,
    revenue,
    genres: (data.genres ?? []).slice(0, 4).map((g) => g.name),
    castMembers: castDetails.map((c) => c.name),
    castDetails,
    intro: (data.overview || "").trim(),
    posterUrl: data.poster_path ? `${TMDB_POSTER_BASE}${data.poster_path}` : null,
    backdropUrl: data.backdrop_path
      ? `${TMDB_BACKDROP_BASE}${data.backdrop_path}`
      : null,
    tmdbVoteAverage: Number((data.vote_average ?? 0).toFixed(1)),
    tmdbVoteCount: data.vote_count ?? 0,
    imdbScore: omdb.imdbScore,
    rottenTomatoesScore: omdb.rottenTomatoesScore,
    metacriticScore: omdb.metacriticScore,
  };
}

interface RawDiscoverResult {
  id: number;
  poster_path?: string | null;
  overview?: string;
  popularity?: number;
  original_language?: string;
}

async function discoverSingleQuery(
  endpoint: string,
  queryParams: Record<string, string | number | undefined>
) {
  const data = await tmdbFetch<{
    page: number;
    total_pages: number;
    results: RawDiscoverResult[];
  }>(endpoint, queryParams);

  return {
    page: data.page,
    totalPages: Math.min(data.total_pages || 1, 50),
    results: (data.results ?? []).filter(
      (item) => Boolean(item.poster_path) && Boolean(item.overview?.trim())
    ),
  };
}

function buildDateParams(type: MediaType, dateGte: string, dateLte: string) {
  if (type === "TV_SERIES") {
    return {
      "first_air_date.gte": dateGte,
      "first_air_date.lte": dateLte,
    };
  }
  return {
    "primary_release_date.gte": dateGte,
    "primary_release_date.lte": dateLte,
  };
}

export async function discoverTmdbByDateRange(params: {
  dateGte: string;
  dateLte: string;
  type: MediaType;
  industry: IndustryBucket;
  minVotesOverride?: number;
  page?: number;
}) {
  const { dateGte, dateLte, type, industry, minVotesOverride, page = 1 } = params;
  const endpoint = type === "TV_SERIES" ? "/discover/tv" : "/discover/movie";
  const dateParams = buildDateParams(type, dateGte, dateLte);

  const baseParams: Record<string, string | number | undefined> = {
    include_adult: "false",
    language: "en-US",
    sort_by: "popularity.desc",
    ...dateParams,
    page,
  };

  if (industry === "BOLLYWOOD") {
    const minVotes = minVotesOverride ?? (type === "TV_SERIES" ? 10 : 15);
    const res = await discoverSingleQuery(endpoint, {
      ...baseParams,
      with_origin_country: "IN",
      "vote_count.gte": minVotes,
    });
    return {
      page: res.page,
      totalPages: res.totalPages,
      results: res.results.filter(
        (r) => !r.original_language || BOLLYWOOD_LANG_CODES.has(r.original_language)
      ),
    };
  }

  if (industry === "OTHERS") {
    // Korean + Japanese merged by popularity
    const minVotes = minVotesOverride ?? (type === "TV_SERIES" ? 15 : 20);
    const [ko, ja] = await Promise.all([
      discoverSingleQuery(endpoint, {
        ...baseParams,
        with_original_language: "ko",
        "vote_count.gte": minVotes,
      }),
      discoverSingleQuery(endpoint, {
        ...baseParams,
        with_original_language: "ja",
        "vote_count.gte": minVotes,
      }),
    ]);

    const seen = new Set<number>();
    const merged: RawDiscoverResult[] = [];
    for (const item of [...ko.results, ...ja.results]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }
    merged.sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));

    return {
      page,
      totalPages: Math.max(ko.totalPages, ja.totalPages),
      results: merged,
    };
  }

  if (industry === "HOLLYWOOD") {
    const minVotes = minVotesOverride ?? (type === "TV_SERIES" ? 40 : 80);
    return discoverSingleQuery(endpoint, {
      ...baseParams,
      with_original_language: "en",
      "vote_count.gte": minVotes,
    });
  }

  // ALL
  const minVotes = minVotesOverride ?? (type === "TV_SERIES" ? 40 : 100);
  return discoverSingleQuery(endpoint, {
    ...baseParams,
    "vote_count.gte": minVotes,
  });
}

export async function discoverTmdbTitles(params: {
  yearStart: number;
  yearEnd: number;
  type: MediaType;
  languageCode?: string;
  industry?: IndustryBucket;
  page?: number;
}) {
  const { yearStart, yearEnd, type, languageCode, industry, page = 1 } = params;
  const resolvedIndustry = industry ?? normalizeIndustryBucket(languageCode);
  return discoverTmdbByDateRange({
    dateGte: `${yearStart}-01-01`,
    dateLte: `${yearEnd}-12-31`,
    type,
    industry: resolvedIndustry,
    page,
  });
}

export async function discoverTmdbRecentWindow(params: {
  daysBack: number;
  daysAhead?: number;
  type: MediaType;
  industry: IndustryBucket;
  page?: number;
}) {
  const { daysBack, daysAhead = 3, type, industry, page = 1 } = params;
  const now = new Date();
  const start = new Date(now.getTime() - daysBack * 24 * 60 * 60 * 1000);
  const end = new Date(now.getTime() + daysAhead * 24 * 60 * 60 * 1000);

  // Opening-week titles have fewer TMDB votes at first; keep thresholds gentle
  const minVotesOverride =
    industry === "HOLLYWOOD"
      ? type === "TV_SERIES"
        ? 8
        : 15
      : industry === "BOLLYWOOD"
        ? 3
        : 5;

  return discoverTmdbByDateRange({
    dateGte: start.toISOString().slice(0, 10),
    dateLte: end.toISOString().slice(0, 10),
    type,
    industry,
    minVotesOverride,
    page,
  });
}

/**
 * Discovers upcoming Movies & TV Series releasing between tomorrow and +monthsAhead
 * (default 6 months) sorted by popularity. Zero vote threshold because future titles
 * haven't released yet!
 */
export async function discoverTmdbUpcoming(params: {
  type: MediaType;
  industry: IndustryBucket;
  monthsAhead?: number;
  page?: number;
}) {
  const { type, industry, monthsAhead = 6, page = 1 } = params;
  const now = new Date();
  const tomorrow = new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000);
  const future = new Date(
    now.getTime() + monthsAhead * 30 * 24 * 60 * 60 * 1000
  );

  return discoverTmdbByDateRange({
    dateGte: tomorrow.toISOString().slice(0, 10),
    dateLte: future.toISOString().slice(0, 10),
    type,
    industry,
    minVotesOverride: 0,
    page,
  });
}
