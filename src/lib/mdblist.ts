import type { MediaType } from "./scoring";

const MDBLIST_API_BASE = "https://api.mdblist.com";

export interface SeasonGuideItem {
  seasonNumber: number;
  name: string;
  episodeCount: number | null;
  airDate: string | null;
  posterUrl: string | null;
  overview?: string | null;
  /** Internal raw TMDB season vote average (0-10) used only for calibration */
  tmdbVoteAverage?: number | null;
  /** Calibrated or manually set CineMontage stepped score (0-5) */
  score?: number | null;
  /** Season-specific Founder's Cut written review */
  review?: string | null;
  /** When true, AI & daily sync will never overwrite this season's review */
  isPersonalReview?: boolean;
  /** When true, daily sync will never overwrite this season's score */
  isManualScore?: boolean;
  /** Cached per-season Approved Critics aggregate */
  criticScore?: number | null;
  criticReviewCount?: number;
  /** Cached per-season Audience (The Room) aggregate */
  roomScore?: number | null;
  roomReviewCount?: number;
}

export interface MdblistDetails {
  imdbId: string | null;
  tagline: string | null;
  certification: string | null;
  digitalReleaseDate: string | null;
  network: string | null;
  studios: string[];
  seasons: SeasonGuideItem[];
  // Private platform ratings (Path A — Admin Studio & Founder's Cut engine only)
  imdbScore: number | null;
  rottenTomatoesScore: number | null;
  metacriticScore: number | null;
  letterboxdScore: number | null;
  traktScore: number | null;
}

export function isMdblistConfigured(): boolean {
  return Boolean(process.env.MDBLIST_API_KEY?.trim());
}

function normalizeDateString(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
}

function toNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Fetches rich multi-platform ratings (IMDb, RT, Metacritic, Letterboxd, Trakt)
 * and premium metadata (tagline, certification, digital release date, network, seasons)
 * for BOTH Movies and TV Series from MDBList in a single call.
 */
export async function fetchMdblistDetails(
  tmdbId: number,
  type: MediaType
): Promise<MdblistDetails | null> {
  const apiKey = process.env.MDBLIST_API_KEY?.trim();
  if (!apiKey || !tmdbId) return null;

  const mediaSegment = type === "TV_SERIES" ? "show" : "movie";
  const url = `${MDBLIST_API_BASE}/tmdb/${mediaSegment}/${tmdbId}?apikey=${encodeURIComponent(apiKey)}`;

  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;

    const data = (await res.json()) as {
      ids?: { imdb?: string | null };
      tagline?: string | null;
      certification?: string | null;
      released_digital?: string | null;
      network?: string | null;
      production_companies?: Array<{ name?: string | null }>;
      ratings?: Array<{
        source?: string;
        value?: number | string | null;
        score?: number | string | null;
      }>;
      seasons?: Array<{
        season_number?: number;
        name?: string | null;
        episode_count?: number | null;
        air_date?: string | null;
        poster_path?: string | null;
      }>;
    };

    const ratings = data.ratings ?? [];
    const findRating = (src: string) =>
      ratings.find((r) => (r.source ?? "").toLowerCase() === src);

    const imdbRaw = toNumber(findRating("imdb")?.value);
    const imdbScore =
      imdbRaw !== null ? Math.min(10, Math.max(0, imdbRaw)) : null;

    const rtRaw = toNumber(findRating("tomatoes")?.value);
    const rottenTomatoesScore =
      rtRaw !== null ? Math.min(100, Math.max(0, rtRaw)) : null;

    const metaRaw = toNumber(findRating("metacritic")?.value);
    const metacriticScore =
      metaRaw !== null ? Math.min(100, Math.max(0, metaRaw)) : null;

    const lbRaw = toNumber(findRating("letterboxd")?.value);
    const letterboxdScore =
      lbRaw !== null
        ? lbRaw > 5
          ? Math.min(5, Math.max(0, Number((lbRaw / 20).toFixed(1))))
          : Math.min(5, Math.max(0, lbRaw))
        : null;

    const traktRaw = toNumber(findRating("trakt")?.value);
    const traktScore =
      traktRaw !== null ? Math.min(100, Math.max(0, traktRaw)) : null;

    const rawSeasons = (data.seasons ?? [])
      .filter((s) => typeof s.season_number === "number" && s.season_number > 0)
      .map((s) => ({
        seasonNumber: s.season_number!,
        name: (s.name ?? "").trim() || `Season ${s.season_number}`,
        episodeCount:
          typeof s.episode_count === "number" && s.episode_count > 0
            ? s.episode_count
            : null,
        airDate: normalizeDateString(s.air_date),
        posterUrl: s.poster_path
          ? `https://image.tmdb.org/t/p/w342${s.poster_path}`
          : null,
      }))
      .sort((a, b) => a.seasonNumber - b.seasonNumber);

    const studios = (data.production_companies ?? [])
      .map((c) => (c.name ?? "").trim())
      .filter(Boolean)
      .slice(0, 3);

    return {
      imdbId: data.ids?.imdb?.trim() || null,
      tagline: data.tagline?.trim() || null,
      certification: data.certification?.trim() || null,
      digitalReleaseDate: normalizeDateString(data.released_digital),
      network: data.network?.trim() || null,
      studios,
      seasons: rawSeasons,
      imdbScore,
      rottenTomatoesScore,
      metacriticScore,
      letterboxdScore,
      traktScore,
    };
  } catch {
    return null;
  }
}
