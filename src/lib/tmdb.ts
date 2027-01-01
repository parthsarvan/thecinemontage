import type { MediaType } from "./scoring";
import {
  fetchMdblistDetails,
  type SeasonGuideItem,
} from "./mdblist";

const TMDB_API_BASE = "https://api.themoviedb.org/3";
const TMDB_POSTER_BASE = "https://image.tmdb.org/t/p/w500";
const TMDB_BACKDROP_BASE = "https://image.tmdb.org/t/p/w1280";
const TMDB_PROFILE_BASE = "https://image.tmdb.org/t/p/w185";
const TMDB_LOGO_BASE = "https://image.tmdb.org/t/p/w92";

// Verified square TMDB app-icon URLs used when TV series fall back to `tv.networks`
// (TMDB's `tv.networks` endpoint returns wide horizontal wordmarks like 92x25 that crop awkwardly in square chips)
const CANONICAL_SQUARE_PROVIDER_LOGOS: Record<string, string> = {
  Netflix: "https://image.tmdb.org/t/p/w92/gkBLKY6aHLKHmlyUlZW21l6hW4X.png",
  "Prime Video": "https://image.tmdb.org/t/p/w92/hZcSuXWwGHuXFqlxbDa4Vg4ry3S.png",
  "Apple TV+": "https://image.tmdb.org/t/p/w92/aeDW7YrusPzEnc2KJIptzfdxR4F.png",
  "Apple TV": "https://image.tmdb.org/t/p/w92/aeDW7YrusPzEnc2KJIptzfdxR4F.png",
  "Disney+": "https://image.tmdb.org/t/p/w92/iLCmLLMD70OxdD9URgc9pHUpwV.png",
  JioHotstar: "https://image.tmdb.org/t/p/w92/lTVa4HMlQ1geqGOsbjTCTZlUHvH.png",
  Max: "https://image.tmdb.org/t/p/w92/m7cewZTFp8XPc8srBKeEwdnOQCv.png",
  Hulu: "https://image.tmdb.org/t/p/w92/liS0wrb71JJQaA3aAx1CqdXl04v.png",
  "Paramount+": "https://image.tmdb.org/t/p/w92/g4Y6n2mUMQbkhEVvZwMKBLLRRTU.png",
  Peacock: "https://image.tmdb.org/t/p/w92/a1UIdq5BrkcAxnxcUhFsNbXnxeu.png",
  Crunchyroll: "https://image.tmdb.org/t/p/w92/uFL3c4Cq8M6WoLymlC5Y8bmGytV.png",
  YouTube: "https://image.tmdb.org/t/p/w92/5Maob4o5w8oZnNeYpCDyVFD3M7X.png",
  SonyLIV: "https://image.tmdb.org/t/p/w92/tacvnnbP2lFnnHE20DfwefuVqZe.png",
  ZEE5: "https://image.tmdb.org/t/p/w92/pfeITyrBqroo4i1L9yuyHOuF8qJ.png",
  "BBC iPlayer": "https://image.tmdb.org/t/p/w92/s01ixaHuRH3Cga8QhlgGkPF8ZjZ.png",
  "Tencent Video": "https://image.tmdb.org/t/p/w92/oxcvMEkpFb1x4I2xQuRH1yxuJoA.png",
  TBS: "https://image.tmdb.org/t/p/w92/rjWg8HVRMuJpznrlD8r28dbMEYi.png",
};

export type WatchProviderType = "THEATER" | "STREAM" | "RENT";

export interface WatchProviderItem {
  name: string;
  logoUrl: string | null;
  type: WatchProviderType;
}

interface TmdbProviderRaw {
  provider_id?: number;
  provider_name?: string;
  logo_path?: string | null;
  display_priority?: number;
}

interface TmdbRegionProvidersRaw {
  flatrate?: TmdbProviderRaw[];
  free?: TmdbProviderRaw[];
  ads?: TmdbProviderRaw[];
  rent?: TmdbProviderRaw[];
  buy?: TmdbProviderRaw[];
}

interface TmdbWatchProvidersPayload {
  results?: Record<string, TmdbRegionProvidersRaw>;
}

const PROVIDER_PRIORITY: Record<string, number> = {
  "In Theaters": 1,
  Netflix: 2,
  "Prime Video": 3,
  "Apple TV+": 4,
  "Disney+": 5,
  JioHotstar: 6,
  Max: 7,
  Hulu: 8,
  "Paramount+": 9,
  Peacock: 10,
  Crunchyroll: 11,
  SonyLIV: 12,
  ZEE5: 13,
  JioCinema: 14,
  MUBI: 15,
  "Lionsgate Play": 16,
  "Apple TV": 20,
  "YouTube": 21,
  "Google Play": 22,
};

function canonicalizeProviderName(rawName: string): string | null {
  const n = rawName.trim();
  if (!n) return null;
  const lower = n.toLowerCase();

  if (lower.includes("netflix")) return "Netflix";
  if (lower.includes("amazon prime") || lower === "prime video") return "Prime Video";
  if (lower === "amazon video" || lower.includes("amazon store")) return "Prime Video";
  if (lower.includes("apple tv plus") || lower.includes("apple tv+")) return "Apple TV+";
  if (lower === "apple tv") return "Apple TV";
  if (lower.includes("hotstar")) return "JioHotstar";
  if (lower.includes("disney plus") || lower === "disney+") return "Disney+";
  if (lower === "max" || lower.startsWith("max ") || lower.includes("hbo max") || lower === "hbo") {
    return "Max";
  }
  if (lower === "hulu" || lower.startsWith("hulu ")) return "Hulu";
  if (lower.includes("paramount")) return "Paramount+";
  if (lower.includes("peacock")) return "Peacock";
  if (lower.includes("crunchyroll")) return "Crunchyroll";
  if (lower.includes("sony liv") || lower === "sonyliv") return "SonyLIV";
  if (lower === "zee5" || lower === "zee 5") return "ZEE5";
  if (lower.includes("jiocinema") || lower.includes("jio cinema")) return "JioCinema";
  if (lower.includes("mubi")) return "MUBI";
  if (lower.includes("lionsgate")) return "Lionsgate Play";
  if (lower.includes("google play")) return "Google Play";
  if (lower === "youtube" || lower === "youtube movies") return "YouTube";
  if (lower.includes("fandango") || lower.includes("vudu")) return "Fandango at Home";
  if (lower === "starz" || lower.startsWith("starz ")) return "STARZ";
  if (lower === "amc+" || lower.startsWith("amc+ ")) return "AMC+";
  if (lower === "shudder" || lower.startsWith("shudder ")) return "Shudder";
  if (lower === "tubi" || lower.startsWith("tubi ")) return "Tubi";
  if (lower === "pluto tv") return "Pluto TV";
  if (lower === "aha") return "aha";
  if (lower === "sun nxt") return "Sun NXT";
  if (lower === "manoramamax") return "ManoramaMAX";
  if (lower === "hoichoi") return "Hoichoi";
  if (lower === "mx player" || lower === "amazon mx player") return "MX Player";

  // Ignore redundant channel wrappers if not matched above
  if (
    lower.includes("amazon channel") ||
    lower.includes("apple tv channel") ||
    lower.includes("roku premium channel") ||
    lower.includes("with ads")
  ) {
    return null;
  }

  return n;
}

/**
 * Extracts a clean, platform-only Where to Watch list (no region labels/picker).
 * Merges streaming providers across US, IN, and GB, deduplicates canonical brands,
 * uses TV network fallback for upcoming series, and detects theatrical releases.
 */
export function extractWatchProviders(params: {
  rawProviders?: TmdbWatchProvidersPayload | null;
  type: MediaType;
  status?: string | null;
  releaseDate?: string | null;
  networks?: Array<{ name?: string; logo_path?: string | null }>;
  productionCompanies?: Array<{ name?: string; logo_path?: string | null }>;
}): WatchProviderItem[] {
  const {
    rawProviders,
    type,
    status,
    releaseDate,
    networks = [],
    productionCompanies = [],
  } = params;
  const results = rawProviders?.results ?? {};
  const regionsToMerge = ["US", "IN", "GB", "CA"];

  const streamMap = new Map<string, WatchProviderItem>();
  const rentMap = new Map<string, WatchProviderItem>();

  for (const region of regionsToMerge) {
    const bucket = results[region];
    if (!bucket) continue;

    for (const p of [...(bucket.flatrate ?? []), ...(bucket.free ?? [])]) {
      const name = canonicalizeProviderName(p.provider_name ?? "");
      if (!name) continue;
      if (!streamMap.has(name)) {
        streamMap.set(name, {
          name,
          logoUrl: p.logo_path ? `${TMDB_LOGO_BASE}${p.logo_path}` : null,
          type: "STREAM",
        });
      }
    }

    for (const p of [...(bucket.rent ?? []), ...(bucket.buy ?? [])]) {
      const name = canonicalizeProviderName(p.provider_name ?? "");
      if (!name || streamMap.has(name)) continue;
      if (!rentMap.has(name)) {
        rentMap.set(name, {
          name,
          logoUrl: p.logo_path ? `${TMDB_LOGO_BASE}${p.logo_path}` : null,
          type: "RENT",
        });
      }
    }
  }

  // Fallback for TV Series (especially Upcoming series before watch/providers populates): use TMDB networks
  // Use verified square app icons for major streamers; omit wide broadcast wordmarks so chips show crisp <Tv /> icon
  if (type === "TV_SERIES" && streamMap.size === 0 && networks.length > 0) {
    for (const net of networks.slice(0, 3)) {
      const name = canonicalizeProviderName(net.name ?? "");
      if (!name) continue;
      if (!streamMap.has(name)) {
        streamMap.set(name, {
          name,
          logoUrl: CANONICAL_SQUARE_PROVIDER_LOGOS[name] ?? null,
          type: "STREAM",
        });
      }
    }
  }

  // Fallback for Upcoming streaming-original Movies (Netflix / Apple TV+ / Prime Video)
  const releaseMs = releaseDate ? Date.parse(`${releaseDate}T00:00:00Z`) : NaN;
  const nowMs = Date.now();
  const isFutureRelease = !Number.isNaN(releaseMs) && releaseMs > nowMs + 2 * 24 * 60 * 60 * 1000;
  const daysSinceRelease = !Number.isNaN(releaseMs)
    ? (nowMs - releaseMs) / (24 * 60 * 60 * 1000)
    : null;

  if (type === "MOVIE" && streamMap.size === 0 && productionCompanies.length > 0) {
    for (const comp of productionCompanies) {
      const lower = (comp.name ?? "").toLowerCase();
      if (lower === "netflix") {
        streamMap.set("Netflix", {
          name: "Netflix",
          logoUrl: CANONICAL_SQUARE_PROVIDER_LOGOS.Netflix,
          type: "STREAM",
        });
      } else if (lower === "apple tv+" || lower === "apple studios") {
        // Apple Studios films often go theatrical first; only mark streaming if not theatrical
      }
    }
  }

  const sortByPriority = (a: WatchProviderItem, b: WatchProviderItem) => {
    const pa = PROVIDER_PRIORITY[a.name] ?? 99;
    const pb = PROVIDER_PRIORITY[b.name] ?? 99;
    if (pa !== pb) return pa - pb;
    return a.name.localeCompare(b.name);
  };

  const streams = Array.from(streamMap.values()).sort(sortByPriority).slice(0, 6);
  const items: WatchProviderItem[] = [...streams];

  // Theatrical detection for Movies with no flatrate streaming yet
  if (type === "MOVIE" && streams.length === 0) {
    const isRecentlyReleased =
      daysSinceRelease !== null && daysSinceRelease >= -3 && daysSinceRelease <= 75;
    const isUpcomingTheatrical =
      isFutureRelease ||
      status === "Post Production" ||
      status === "In Production" ||
      status === "Planned";

    if (isRecentlyReleased || isUpcomingTheatrical) {
      items.unshift({
        name: "In Theaters",
        logoUrl: null,
        type: "THEATER",
      });
    }
  }

  // If still no streaming platforms (e.g. older or PVOD movie), surface top 3 Rent/Buy platforms
  if (streams.length === 0 && rentMap.size > 0) {
    const rents = Array.from(rentMap.values())
      .filter((r) => ["Apple TV", "Prime Video", "YouTube", "Google Play", "Fandango at Home"].includes(r.name))
      .sort(sortByPriority)
      .slice(0, 3);
    items.push(...rents);
  }

  return items;
}

export async function fetchTmdbWatchProviders(params: {
  tmdbId: number;
  type: MediaType;
  status?: string | null;
  releaseDate?: string | null;
}): Promise<WatchProviderItem[]> {
  const { tmdbId, type, status, releaseDate } = params;
  const endpoint =
    type === "TV_SERIES"
      ? `/tv/${tmdbId}/watch/providers`
      : `/movie/${tmdbId}/watch/providers`;
  try {
    const rawProviders = await tmdbFetch<TmdbWatchProvidersPayload>(endpoint);
    let networks: Array<{ name?: string; logo_path?: string | null }> = [];
    let productionCompanies: Array<{ name?: string; logo_path?: string | null }> = [];

    const hasAnyRegion = Boolean(
      rawProviders.results?.US?.flatrate?.length ||
        rawProviders.results?.IN?.flatrate?.length ||
        rawProviders.results?.GB?.flatrate?.length
    );

    if (!hasAnyRegion) {
      try {
        const meta = await tmdbFetch<{
          networks?: Array<{ name?: string; logo_path?: string | null }>;
          production_companies?: Array<{ name?: string; logo_path?: string | null }>;
        }>(type === "TV_SERIES" ? `/tv/${tmdbId}` : `/movie/${tmdbId}`, {
          language: "en-US",
        });
        networks = meta.networks ?? [];
        productionCompanies = meta.production_companies ?? [];
      } catch {
        // ignore fallback lookup failure
      }
    }

    return extractWatchProviders({
      rawProviders,
      type,
      status,
      releaseDate,
      networks,
      productionCompanies,
    });
  } catch {
    return [];
  }
}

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

interface TmdbVideoItem {
  key?: string;
  site?: string;
  type?: string;
  official?: boolean;
  name?: string;
  iso_639_1?: string;
}

/**
 * Extracts a clean 11-char YouTube video key from a raw key or full YouTube URL.
 */
export function parseYouTubeKey(input?: string | null): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
    if (host === "youtu.be") {
      const id = parsed.pathname.replace(/^\/+/, "").split("/")[0];
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "youtube-nocookie.com"
    ) {
      const v = parsed.searchParams.get("v");
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
      const parts = parsed.pathname.split("/").filter(Boolean);
      if (
        (parts[0] === "embed" || parts[0] === "shorts" || parts[0] === "live") &&
        parts[1] &&
        /^[A-Za-z0-9_-]{11}$/.test(parts[1])
      ) {
        return parts[1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Picks the best official YouTube Trailer or Teaser key from TMDB's videos list.
 */
export function selectBestTrailerKey(videos?: TmdbVideoItem[]): string | null {
  if (!videos || videos.length === 0) return null;

  const yt = videos.filter(
    (v) =>
      v.site === "YouTube" &&
      Boolean(v.key) &&
      /^[A-Za-z0-9_-]{11}$/.test(v.key!) &&
      (v.type === "Trailer" || v.type === "Teaser")
  );
  if (yt.length === 0) return null;

  const rank = (v: TmdbVideoItem): number => {
    let score = 0;
    if (v.type === "Trailer") score += 40;
    else if (v.type === "Teaser") score += 20;
    if (v.official) score += 20;
    if (v.name && /official\s+trailer/i.test(v.name)) score += 10;
    if (v.iso_639_1 === "en") score += 5;
    return score;
  };

  yt.sort((a, b) => rank(b) - rank(a));
  return yt[0]?.key ?? null;
}

export async function fetchTmdbTrailerKey(
  tmdbId: number,
  type: MediaType
): Promise<string | null> {
  const endpoint =
    type === "TV_SERIES" ? `/tv/${tmdbId}/videos` : `/movie/${tmdbId}/videos`;
  try {
    // First try en-US; if empty (common for Bollywood/Korean/Japanese), try all languages
    const enData = await tmdbFetch<{ results?: TmdbVideoItem[] }>(endpoint, {
      language: "en-US",
    });
    const enKey = selectBestTrailerKey(enData.results);
    if (enKey) return enKey;

    const allData = await tmdbFetch<{ results?: TmdbVideoItem[] }>(endpoint);
    return selectBestTrailerKey(allData.results);
  } catch {
    return null;
  }
}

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
  tmdbPersonId?: number | null;
  name: string;
  character: string | null;
  profileUrl: string | null;
}

export interface TmdbPersonProfile {
  tmdbPersonId: number;
  name: string;
  birthday: string | null;
  deathday: string | null;
  placeOfBirth: string | null;
  biography: string | null;
  knownForDepartment: string | null;
  profileUrl: string | null;
}

export interface TmdbFullDetails {
  tmdbId: number;
  imdbId: string | null;
  title: string;
  type: MediaType;
  releaseYear: number;
  releaseDate: string | null;
  latestSeasonAirDate: string | null;
  runtime: string | null;
  status: string | null;
  language: string;
  originalLanguageCode: string;
  tagline: string | null;
  certification: string | null;
  directorOrCreator: string | null;
  networkOrStudio: string | null;
  digitalReleaseDate: string | null;
  seasons: SeasonGuideItem[];
  budget: number | null;
  revenue: number | null;
  genres: string[];
  castMembers: string[];
  castDetails: CastDetailItem[];
  intro: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  trailerKey: string | null;
  watchProviders: WatchProviderItem[];
  tmdbVoteAverage: number;
  tmdbVoteCount: number;
  imdbScore: number | null;
  rottenTomatoesScore: number | null;
  metacriticScore: number | null;
  letterboxdScore: number | null;
  traktScore: number | null;
}

function extractTmdbCertification(params: {
  type: MediaType;
  releaseDates?: {
    results?: Array<{
      iso_3166_1?: string;
      release_dates?: Array<{ certification?: string | null }>;
    }>;
  };
  contentRatings?: {
    results?: Array<{ iso_3166_1?: string; rating?: string | null }>;
  };
}): string | null {
  const preferredRegions = ["US", "IN", "GB"];
  if (params.type === "TV_SERIES") {
    const list = params.contentRatings?.results ?? [];
    for (const region of preferredRegions) {
      const match = list.find(
        (r) => r.iso_3166_1 === region && r.rating && r.rating.trim()
      );
      if (match?.rating) return match.rating.trim();
    }
    const anyMatch = list.find((r) => r.rating && r.rating.trim());
    return anyMatch?.rating?.trim() || null;
  }

  const list = params.releaseDates?.results ?? [];
  for (const region of preferredRegions) {
    const entry = list.find((r) => r.iso_3166_1 === region);
    const cert = entry?.release_dates?.find(
      (d) => d.certification && d.certification.trim()
    )?.certification;
    if (cert) return cert.trim();
  }
  return null;
}

export async function getTmdbFullDetails(
  tmdbId: number,
  type: MediaType,
  options?: { skipOmdb?: boolean }
): Promise<TmdbFullDetails> {
  const endpoint = type === "TV_SERIES" ? `/tv/${tmdbId}` : `/movie/${tmdbId}`;
  const appendFields =
    type === "TV_SERIES"
      ? "credits,external_ids,videos,watch/providers,content_ratings"
      : "credits,external_ids,videos,watch/providers,release_dates";

  const [data, mdblist] = await Promise.all([
    tmdbFetch<{
      id: number;
      title?: string;
      name?: string;
      tagline?: string | null;
      release_date?: string;
      first_air_date?: string;
      last_air_date?: string;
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
      created_by?: Array<{ name?: string | null }>;
      credits?: {
        cast?: Array<{
          id?: number;
          name: string;
          character?: string | null;
          profile_path?: string | null;
        }>;
        crew?: Array<{
          name?: string | null;
          job?: string | null;
        }>;
      };
      videos?: {
        results?: TmdbVideoItem[];
      };
      seasons?: Array<{
        season_number?: number;
        name?: string | null;
        episode_count?: number | null;
        air_date?: string | null;
        poster_path?: string | null;
        overview?: string | null;
        vote_average?: number | null;
      }>;
      networks?: Array<{ name?: string; logo_path?: string | null }>;
      production_companies?: Array<{ name?: string; logo_path?: string | null }>;
      "watch/providers"?: TmdbWatchProvidersPayload;
      release_dates?: {
        results?: Array<{
          iso_3166_1?: string;
          release_dates?: Array<{ certification?: string | null }>;
        }>;
      };
      content_ratings?: {
        results?: Array<{ iso_3166_1?: string; rating?: string | null }>;
      };
    }>(endpoint, {
      append_to_response: appendFields,
      language: "en-US",
    }),
    options?.skipOmdb ? Promise.resolve(null) : fetchMdblistDetails(tmdbId, type),
  ]);

  const rawDate = type === "TV_SERIES" ? data.first_air_date : data.release_date;
  const parsedDate =
    rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null;

  // For returning TV Series (e.g. Emily in Paris Season 6), track latest season premiere date
  const tmdbSeasons: SeasonGuideItem[] =
    type === "TV_SERIES"
      ? (data.seasons ?? [])
          .filter((s) => typeof s.season_number === "number" && s.season_number > 0)
          .map((s) => ({
            seasonNumber: s.season_number!,
            name: (s.name ?? "").trim() || `Season ${s.season_number}`,
            episodeCount:
              typeof s.episode_count === "number" && s.episode_count > 0
                ? s.episode_count
                : null,
            airDate:
              s.air_date && /^\d{4}-\d{2}-\d{2}$/.test(s.air_date)
                ? s.air_date
                : null,
            posterUrl: s.poster_path
              ? `https://image.tmdb.org/t/p/w342${s.poster_path}`
              : null,
            overview: s.overview?.trim() || null,
            tmdbVoteAverage:
              typeof s.vote_average === "number" && s.vote_average > 0
                ? Number(s.vote_average.toFixed(2))
                : null,
          }))
          .sort((a, b) => a.seasonNumber - b.seasonNumber)
      : [];

  const mergedSeasons =
    tmdbSeasons.length > 0 ? tmdbSeasons : mdblist?.seasons ?? [];

  const nowIso = new Date().toISOString().slice(0, 10);
  const latestAiredSeasonDate =
    type === "TV_SERIES"
      ? [...mergedSeasons]
          .map((s) => s.airDate)
          .filter((d): d is string => Boolean(d && d <= nowIso))
          .sort()
          .pop() ??
        (data.last_air_date && /^\d{4}-\d{2}-\d{2}$/.test(data.last_air_date)
          ? data.last_air_date
          : null)
      : null;

  const effectiveReleaseDate =
    type === "TV_SERIES" && latestAiredSeasonDate
      ? latestAiredSeasonDate
      : parsedDate;

  const releaseYear =
    parsedDate && !Number.isNaN(Number(parsedDate.slice(0, 4)))
      ? Number(parsedDate.slice(0, 4))
      : new Date().getFullYear();

  const runtime =
    type === "TV_SERIES"
      ? data.number_of_seasons
        ? `${data.number_of_seasons} ${data.number_of_seasons === 1 ? "Season" : "Seasons"}`
        : null
      : formatRuntime(data.runtime);

  const imdbId =
    data.imdb_id || data.external_ids?.imdb_id || mdblist?.imdbId || null;

  // Smart Hybrid Ratings: MDBList primary (1 call = IMDb + RT + Metacritic + Letterboxd + Trakt),
  // OMDb ONLY as fallback if IMDb, RT, or Metacritic is still missing!
  let imdbScore = mdblist?.imdbScore ?? null;
  let rottenTomatoesScore = mdblist?.rottenTomatoesScore ?? null;
  let metacriticScore = mdblist?.metacriticScore ?? null;
  const letterboxdScore = mdblist?.letterboxdScore ?? null;
  const traktScore = mdblist?.traktScore ?? null;

  const needsOmdbFallback =
    !options?.skipOmdb &&
    Boolean(imdbId) &&
    (imdbScore === null ||
      (type === "MOVIE" &&
        (rottenTomatoesScore === null || metacriticScore === null)));

  if (needsOmdbFallback && imdbId) {
    const omdb = await fetchOmdbRatings(imdbId);
    imdbScore = imdbScore ?? omdb.imdbScore;
    rottenTomatoesScore = rottenTomatoesScore ?? omdb.rottenTomatoesScore;
    metacriticScore = metacriticScore ?? omdb.metacriticScore;
  }

  const castDetails: CastDetailItem[] = (data.credits?.cast ?? [])
    .slice(0, 12)
    .map((c) => ({
      tmdbPersonId: typeof c.id === "number" ? c.id : null,
      name: c.name,
      character: c.character?.trim() || null,
      profileUrl: c.profile_path ? `${TMDB_PROFILE_BASE}${c.profile_path}` : null,
    }));

  const dedupeNames = (names: Array<string | undefined | null>) => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of names) {
      const clean = raw?.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(clean);
    }
    return out;
  };

  const directorOrCreator =
    type === "TV_SERIES"
      ? dedupeNames((data.created_by ?? []).map((c) => c.name))
          .slice(0, 2)
          .join(", ") || null
      : dedupeNames(
          (data.credits?.crew ?? [])
            .filter((c) => c.job === "Director")
            .map((c) => c.name)
        )
          .slice(0, 2)
          .join(", ") || null;

  const networkOrStudio =
    type === "TV_SERIES"
      ? mdblist?.network ||
        dedupeNames((data.networks ?? []).map((n) => n.name))
          .slice(0, 2)
          .join(", ") ||
        null
      : dedupeNames((data.production_companies ?? []).map((c) => c.name))
          .slice(0, 2)
          .join(", ") ||
        dedupeNames(mdblist?.studios ?? []).slice(0, 2).join(", ") ||
        null;

  const tagline = data.tagline?.trim() || mdblist?.tagline || null;
  const certification =
    extractTmdbCertification({
      type,
      releaseDates: data.release_dates,
      contentRatings: data.content_ratings,
    }) ||
    mdblist?.certification ||
    null;

  const budget =
    typeof data.budget === "number" && data.budget > 0 ? data.budget : null;
  const revenue =
    typeof data.revenue === "number" && data.revenue > 0 ? data.revenue : null;

  let trailerKey = selectBestTrailerKey(data.videos?.results);
  if (!trailerKey && data.original_language && data.original_language !== "en") {
    // Non-English titles (Bollywood / Korean / Japanese) often tag their official trailer in native language
    trailerKey = await fetchTmdbTrailerKey(data.id, type);
  }

  const watchProviders = extractWatchProviders({
    rawProviders: data["watch/providers"],
    type,
    status: data.status?.trim() || null,
    releaseDate: effectiveReleaseDate,
    networks: data.networks,
    productionCompanies: data.production_companies,
  });

  return {
    tmdbId: data.id,
    imdbId,
    title: (type === "TV_SERIES" ? data.name : data.title) || "Untitled",
    type,
    releaseYear,
    releaseDate: effectiveReleaseDate,
    latestSeasonAirDate: latestAiredSeasonDate,
    runtime,
    status: data.status?.trim() || null,
    language: formatLanguage(data.original_language),
    originalLanguageCode: data.original_language || "en",
    tagline,
    certification,
    directorOrCreator,
    networkOrStudio,
    digitalReleaseDate: mdblist?.digitalReleaseDate ?? null,
    seasons: mergedSeasons,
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
    trailerKey,
    watchProviders,
    tmdbVoteAverage: Number((data.vote_average ?? 0).toFixed(1)),
    tmdbVoteCount: data.vote_count ?? 0,
    imdbScore,
    rottenTomatoesScore,
    metacriticScore,
    letterboxdScore,
    traktScore,
  };
}

/**
 * Fetches actor/person birthday, birthplace & short bio from TMDB (by ID or name lookup)
 * for hover age tooltips & actor mini-profile sheets.
 */
export async function fetchTmdbPersonProfile(params: {
  personId?: number | null;
  name?: string | null;
}): Promise<TmdbPersonProfile | null> {
  if (!isTmdbConfigured()) return null;

  let resolvedId = params.personId && params.personId > 0 ? params.personId : null;
  if (!resolvedId && params.name?.trim()) {
    try {
      const search = await tmdbFetch<{
        results?: Array<{ id: number; name?: string }>;
      }>("/search/person", {
        query: params.name.trim(),
        include_adult: "false",
        language: "en-US",
        page: 1,
      });
      resolvedId = search.results?.[0]?.id ?? null;
    } catch {
      return null;
    }
  }

  if (!resolvedId) return null;

  try {
    const person = await tmdbFetch<{
      id: number;
      name?: string;
      birthday?: string | null;
      deathday?: string | null;
      place_of_birth?: string | null;
      biography?: string | null;
      known_for_department?: string | null;
      profile_path?: string | null;
    }>(`/person/${resolvedId}`, { language: "en-US" });

    return {
      tmdbPersonId: person.id,
      name: person.name?.trim() || params.name?.trim() || "Unknown",
      birthday:
        person.birthday && /^\d{4}-\d{2}-\d{2}$/.test(person.birthday)
          ? person.birthday
          : null,
      deathday:
        person.deathday && /^\d{4}-\d{2}-\d{2}$/.test(person.deathday)
          ? person.deathday
          : null,
      placeOfBirth: person.place_of_birth?.trim() || null,
      biography: person.biography?.trim() || null,
      knownForDepartment: person.known_for_department?.trim() || null,
      profileUrl: person.profile_path
        ? `${TMDB_PROFILE_BASE}${person.profile_path}`
        : null,
    };
  } catch {
    return null;
  }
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

// Major Indian OTT streaming networks on TMDB (Netflix, Prime Video, Disney+ Hotstar / JioHotstar,
// ZEE5, SonyLIV, JioCinema, MX Player, Apple TV+) — catches Indian web series even with low TMDB votes
// while keeping daily broadcast TV soap operas out.
const INDIAN_OTT_NETWORK_IDS = "213|1024|3919|2590|2677|4330|3022|2552";
const NON_SCRIPTED_TV_GENRES = "10767,10763,10766,10764";

function buildDateParams(
  type: MediaType,
  dateGte: string,
  dateLte: string,
  useEpisodeAirDate = false
) {
  if (type === "TV_SERIES") {
    if (useEpisodeAirDate) {
      return {
        "air_date.gte": dateGte,
        "air_date.lte": dateLte,
        // Exclude Talk (10767), News (10763), Soap (10766), Reality (10764) so returning
        // scripted hits like Emily in Paris, Stranger Things, Call Me Bae surface cleanly
        without_genres: NON_SCRIPTED_TV_GENRES,
      };
    }
    return {
      "first_air_date.gte": dateGte,
      "first_air_date.lte": dateLte,
      without_genres: NON_SCRIPTED_TV_GENRES,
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
  useEpisodeAirDate?: boolean;
  page?: number;
}) {
  const {
    dateGte,
    dateLte,
    type,
    industry,
    minVotesOverride,
    useEpisodeAirDate = false,
    page = 1,
  } = params;
  const endpoint = type === "TV_SERIES" ? "/discover/tv" : "/discover/movie";
  const dateParams = buildDateParams(type, dateGte, dateLte, useEpisodeAirDate);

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

  // Opening-week titles have fewer TMDB votes at first (e.g. major Dec theatrical/OTT drops
  // that already have IGN/RT/IMDb scores); keep discovery gentle and let score/quality gates filter.
  const minVotesOverride =
    industry === "HOLLYWOOD"
      ? type === "TV_SERIES"
        ? 5
        : 5
      : industry === "BOLLYWOOD"
        ? 2
        : 4;

  const dateGte = start.toISOString().slice(0, 10);
  const dateLte = end.toISOString().slice(0, 10);

  if (type === "TV_SERIES") {
    // Query BOTH new Season 1 premieres AND returning hit series with newly aired episodes
    // (e.g. Emily in Paris, Call Me Bae, Panchayat, Stranger Things, Severance)
    const returningMinVotes =
      industry === "HOLLYWOOD" ? 80 : industry === "BOLLYWOOD" ? 5 : 25;

    const queries: Array<Promise<{ page: number; totalPages: number; results: RawDiscoverResult[] }>> = [
      discoverTmdbByDateRange({
        dateGte,
        dateLte,
        type,
        industry,
        minVotesOverride,
        useEpisodeAirDate: false,
        page,
      }),
      discoverTmdbByDateRange({
        dateGte,
        dateLte,
        type,
        industry,
        minVotesOverride: returningMinVotes,
        useEpisodeAirDate: true,
        page,
      }),
    ];

    // Dedicated Indian OTT Streaming Network Lane: catches major Hindi/Indian web series
    // on Prime Video, Netflix, JioHotstar, ZEE5, SonyLIV even when TMDB vote count is low (0–10)
    // while filtering out daily TV serials & soaps.
    if (industry === "BOLLYWOOD") {
      queries.push(
        discoverSingleQuery("/discover/tv", {
          include_adult: "false",
          language: "en-US",
          sort_by: "popularity.desc",
          with_origin_country: "IN",
          with_networks: INDIAN_OTT_NETWORK_IDS,
          without_genres: NON_SCRIPTED_TV_GENRES,
          "first_air_date.gte": dateGte,
          "first_air_date.lte": dateLte,
          page,
        }),
        discoverSingleQuery("/discover/tv", {
          include_adult: "false",
          language: "en-US",
          sort_by: "popularity.desc",
          with_origin_country: "IN",
          with_networks: INDIAN_OTT_NETWORK_IDS,
          without_genres: NON_SCRIPTED_TV_GENRES,
          "air_date.gte": dateGte,
          "air_date.lte": dateLte,
          page,
        })
      );
    }

    const batches = await Promise.all(queries);

    const seen = new Set<number>();
    const merged: RawDiscoverResult[] = [];
    for (const batch of batches) {
      for (const item of batch.results) {
        if (
          industry === "BOLLYWOOD" &&
          item.original_language &&
          !BOLLYWOOD_LANG_CODES.has(item.original_language)
        ) {
          continue;
        }
        if (!seen.has(item.id)) {
          seen.add(item.id);
          merged.push(item);
        }
      }
    }
    merged.sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));

    return {
      page,
      totalPages: Math.max(...batches.map((b) => b.totalPages)),
      results: merged,
    };
  }

  return discoverTmdbByDateRange({
    dateGte,
    dateLte,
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
/**
 * Discovers upcoming Movies & TV Series releasing between tomorrow and +daysAhead
 * (default 60 days) sorted by popularity across Hollywood, Bollywood, and Others.
 * For TV Series, queries BOTH brand-new Season 1 premieres AND returning hit series
 * with a new season airing in the next 60 days (e.g. 3 Body Problem Season 2).
 */
export async function discoverTmdbUpcoming(params: {
  type: MediaType;
  industry: IndustryBucket;
  daysAhead?: number;
  monthsAhead?: number;
  page?: number;
}) {
  const { type, industry, daysAhead, monthsAhead, page = 1 } = params;
  const windowDays = daysAhead ?? (monthsAhead ? monthsAhead * 30 : 60);
  const now = new Date();
  const tomorrow = new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000);
  const future = new Date(now.getTime() + windowDays * 24 * 60 * 60 * 1000);
  const dateGte = tomorrow.toISOString().slice(0, 10);
  const dateLte = future.toISOString().slice(0, 10);

  if (type === "TV_SERIES") {
    const returningMinVotes =
      industry === "HOLLYWOOD" ? 60 : industry === "BOLLYWOOD" ? 5 : 20;

    const queries: Array<
      Promise<{ page: number; totalPages: number; results: RawDiscoverResult[] }>
    > = [
      // 1. Brand-new Season 1 premieres (zero vote gate since unreleased)
      discoverTmdbByDateRange({
        dateGte,
        dateLte,
        type,
        industry,
        minVotesOverride: 0,
        useEpisodeAirDate: false,
        page,
      }),
      // 2. Returning hit series with an upcoming new season airing in the next 60 days
      discoverTmdbByDateRange({
        dateGte,
        dateLte,
        type,
        industry,
        minVotesOverride: returningMinVotes,
        useEpisodeAirDate: true,
        page,
      }),
    ];

    if (industry === "BOLLYWOOD") {
      queries.push(
        discoverSingleQuery("/discover/tv", {
          include_adult: "false",
          language: "en-US",
          sort_by: "popularity.desc",
          with_origin_country: "IN",
          with_networks: INDIAN_OTT_NETWORK_IDS,
          without_genres: NON_SCRIPTED_TV_GENRES,
          "first_air_date.gte": dateGte,
          "first_air_date.lte": dateLte,
          page,
        }),
        discoverSingleQuery("/discover/tv", {
          include_adult: "false",
          language: "en-US",
          sort_by: "popularity.desc",
          with_origin_country: "IN",
          with_networks: INDIAN_OTT_NETWORK_IDS,
          without_genres: NON_SCRIPTED_TV_GENRES,
          "air_date.gte": dateGte,
          "air_date.lte": dateLte,
          page,
        })
      );
    }

    const batches = await Promise.all(queries);
    const seen = new Set<number>();
    const merged: RawDiscoverResult[] = [];
    for (const batch of batches) {
      for (const item of batch.results) {
        if (
          industry === "BOLLYWOOD" &&
          item.original_language &&
          !BOLLYWOOD_LANG_CODES.has(item.original_language)
        ) {
          continue;
        }
        if (!seen.has(item.id)) {
          seen.add(item.id);
          merged.push(item);
        }
      }
    }
    merged.sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
    return {
      page,
      totalPages: Math.max(...batches.map((b) => b.totalPages)),
      results: merged,
    };
  }

  return discoverTmdbByDateRange({
    dateGte,
    dateLte,
    type,
    industry,
    minVotesOverride: 0,
    page,
  });
}

export const NOW_PLAYING_REGIONS = ["US", "IN", "GB", "KR", "JP"] as const;

/**
 * Fetches TMDB's official free `/3/movie/now_playing` list across key global markets
 * (US, IN, GB pages 1–4; KR, JP pages 1–2 — 16 lightweight free calls total) and
 * returns a map of `tmdbId -> array of region codes` currently playing in theaters.
 */
export async function fetchNowPlayingByRegions(): Promise<
  Map<number, string[]>
> {
  const regionMap = new Map<number, Set<string>>();
  if (!isTmdbConfigured()) return new Map();

  // Top 20 global cinema markets (100% free TMDB endpoint, 0 MDBList calls):
  // 4 pages (80 movies) for primary markets (US, IN, GB) and 2 pages (40 movies) for the other 17 countries.
  const deepRegions = ["US", "IN", "GB"];
  const standardRegions = [
    "CA",
    "AU",
    "NZ",
    "IE",
    "FR",
    "DE",
    "ES",
    "IT",
    "NL",
    "SE",
    "JP",
    "KR",
    "SG",
    "AE",
    "MX",
    "BR",
    "ZA",
  ];

  const tasks: Array<{ region: string; page: number }> = [];
  for (const region of deepRegions) {
    for (let page = 1; page <= 4; page++) {
      tasks.push({ region, page });
    }
  }
  for (const region of standardRegions) {
    for (let page = 1; page <= 2; page++) {
      tasks.push({ region, page });
    }
  }

  // Run in gentle parallel waves of 10 so TMDB stays fast and never throttles
  for (let i = 0; i < tasks.length; i += 10) {
    const wave = tasks.slice(i, i + 10);
    const results = await Promise.allSettled(
      wave.map(async ({ region, page }) => {
        const data = await tmdbFetch<{
          results?: Array<{ id?: number }>;
        }>("/movie/now_playing", {
          region,
          language: "en-US",
          page,
        });
        return {
          region,
          ids: (data.results ?? [])
            .map((r) => r.id)
            .filter((id): id is number => typeof id === "number" && id > 0),
        };
      })
    );

    for (const res of results) {
      if (res.status !== "fulfilled") continue;
      const { region, ids } = res.value;
      for (const id of ids) {
        let set = regionMap.get(id);
        if (!set) {
          set = new Set<string>();
          regionMap.set(id, set);
        }
        set.add(region);
      }
    }
  }

  const out = new Map<number, string[]>();
  for (const [id, set] of regionMap.entries()) {
    out.set(id, Array.from(set));
  }
  return out;
}
