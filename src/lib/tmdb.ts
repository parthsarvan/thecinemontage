import type { MediaType } from "./scoring";

const TMDB_API_BASE = "https://api.themoviedb.org/3";
const TMDB_POSTER_BASE = "https://image.tmdb.org/t/p/w500";
const TMDB_BACKDROP_BASE = "https://image.tmdb.org/t/p/w1280";
const TMDB_PROFILE_BASE = "https://image.tmdb.org/t/p/w185";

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
}

export async function fetchOmdbRatings(imdbId: string): Promise<OmdbRatings> {
  const omdbKey = process.env.OMDB_API_KEY?.trim();
  if (!omdbKey || !imdbId) {
    return { imdbScore: null, rottenTomatoesScore: null };
  }

  try {
    const url = `https://www.omdbapi.com/?i=${encodeURIComponent(imdbId)}&apikey=${encodeURIComponent(omdbKey)}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return { imdbScore: null, rottenTomatoesScore: null };

    const data = (await res.json()) as {
      Response?: string;
      imdbRating?: string;
      Ratings?: Array<{ Source: string; Value: string }>;
    };

    if (data.Response === "False") {
      return { imdbScore: null, rottenTomatoesScore: null };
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

    return { imdbScore, rottenTomatoesScore };
  } catch {
    return { imdbScore: null, rottenTomatoesScore: null };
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
  budget: number | null;
  revenue: number | null;
  genres: string[];
  castMembers: string[];
  castDetails: CastDetailItem[];
  intro: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  tmdbVoteAverage: number;
  imdbScore: number | null;
  rottenTomatoesScore: number | null;
}

export async function getTmdbFullDetails(
  tmdbId: number,
  type: MediaType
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
  const omdb = imdbId ? await fetchOmdbRatings(imdbId) : { imdbScore: null, rottenTomatoesScore: null };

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
    imdbScore: omdb.imdbScore,
    rottenTomatoesScore: omdb.rottenTomatoesScore,
  };
}

export async function discoverTmdbTitles(params: {
  yearStart: number;
  yearEnd: number;
  type: MediaType;
  languageCode?: string;
  page?: number;
}) {
  const { yearStart, yearEnd, type, languageCode, page = 1 } = params;
  const endpoint = type === "TV_SERIES" ? "/discover/tv" : "/discover/movie";
  const minVotes = languageCode && languageCode !== "en" ? 30 : 120;

  const queryParams: Record<string, string | number | undefined> = {
    include_adult: "false",
    language: "en-US",
    sort_by: "popularity.desc",
    "vote_count.gte": minVotes,
    page,
  };

  if (type === "TV_SERIES") {
    queryParams["first_air_date.gte"] = `${yearStart}-01-01`;
    queryParams["first_air_date.lte"] = `${yearEnd}-12-31`;
  } else {
    queryParams["primary_release_date.gte"] = `${yearStart}-01-01`;
    queryParams["primary_release_date.lte"] = `${yearEnd}-12-31`;
  }

  if (languageCode && languageCode !== "ALL") {
    queryParams.with_original_language = languageCode;
  }

  const data = await tmdbFetch<{
    page: number;
    total_pages: number;
    results: Array<{
      id: number;
      poster_path?: string | null;
      overview?: string;
    }>;
  }>(endpoint, queryParams);

  return {
    page: data.page,
    totalPages: Math.min(data.total_pages || 1, 50),
    results: (data.results ?? []).filter(
      (item) => Boolean(item.poster_path) && Boolean(item.overview?.trim())
    ),
  };
}
