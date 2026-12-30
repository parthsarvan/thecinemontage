export type MediaType = "MOVIE" | "TV_SERIES";

export const STEPPED_SCALE = [
  0, 0.3, 0.5, 0.7, 1, 1.3, 1.5, 1.7, 2, 2.3, 2.5, 2.7, 3, 3.3, 3.5, 3.7, 4,
  4.3, 4.5, 4.7, 5,
] as const;

export type SteppedScore = (typeof STEPPED_SCALE)[number];

export interface PlatformConfig {
  key: keyof PlatformScoresInput;
  label: string;
  shortLabel: string;
  max: number;
  step: number;
  unit: string;
  placeholder: string;
}

export interface PlatformScoresInput {
  imdbScore?: number | null;
  rottenTomatoesScore?: number | null;
  metacriticScore?: number | null;
  ignScore?: number | null;
  indianExpressScore?: number | null;
  toiScore?: number | null;
  letterboxdScore?: number | null;
  justWatchScore?: number | null;
  traktScore?: number | null;
  bollywoodHungamaScore?: number | null;
  moctaleScore?: number | null;
}

export const PLATFORM_CONFIGS: PlatformConfig[] = [
  {
    key: "imdbScore",
    label: "IMDb",
    shortLabel: "IMDb",
    max: 10,
    step: 0.1,
    unit: "/ 10",
    placeholder: "e.g. 8.4",
  },
  {
    key: "rottenTomatoesScore",
    label: "Rotten Tomatoes",
    shortLabel: "RT",
    max: 100,
    step: 1,
    unit: "%",
    placeholder: "e.g. 92",
  },
  {
    key: "metacriticScore",
    label: "Metacritic",
    shortLabel: "Metacritic",
    max: 100,
    step: 1,
    unit: "/ 100",
    placeholder: "e.g. 81",
  },
  {
    key: "ignScore",
    label: "IGN",
    shortLabel: "IGN",
    max: 10,
    step: 0.5,
    unit: "/ 10",
    placeholder: "e.g. 8.0",
  },
  {
    key: "indianExpressScore",
    label: "Indian Express",
    shortLabel: "Ind. Express",
    max: 5,
    step: 0.5,
    unit: "/ 5",
    placeholder: "e.g. 3.5",
  },
  {
    key: "toiScore",
    label: "Times of India (TOI)",
    shortLabel: "TOI",
    max: 5,
    step: 0.5,
    unit: "/ 5",
    placeholder: "e.g. 4.0",
  },
  {
    key: "letterboxdScore",
    label: "Letterboxd",
    shortLabel: "Letterboxd",
    max: 5,
    step: 0.1,
    unit: "/ 5",
    placeholder: "e.g. 4.2",
  },
  {
    key: "justWatchScore",
    label: "JustWatch",
    shortLabel: "JustWatch",
    max: 100,
    step: 1,
    unit: "%",
    placeholder: "e.g. 86",
  },
  {
    key: "traktScore",
    label: "Trakt",
    shortLabel: "Trakt",
    max: 100,
    step: 1,
    unit: "%",
    placeholder: "e.g. 83",
  },
  {
    key: "bollywoodHungamaScore",
    label: "Bollywood Hungama",
    shortLabel: "B. Hungama",
    max: 5,
    step: 0.5,
    unit: "/ 5",
    placeholder: "e.g. 4.0",
  },
  {
    key: "moctaleScore",
    label: "Moctale",
    shortLabel: "Moctale",
    max: 100,
    step: 1,
    unit: "%",
    placeholder: "e.g. 88",
  },
];

/**
 * Clamps any numeric value to [0, 5] and snaps to the nearest allowed stepped score.
 * Equidistant values break upward for a clean, deterministic progression.
 */
export function snapToSteppedScale(value: number): SteppedScore {
  const clamped = Math.max(0, Math.min(5, value));
  let best: SteppedScore = STEPPED_SCALE[0];
  let bestDiff = Math.abs(clamped - best);

  for (const candidate of STEPPED_SCALE) {
    const diff = Math.abs(clamped - candidate);
    if (diff < bestDiff - 1e-9 || (Math.abs(diff - bestDiff) <= 1e-9 && candidate > best)) {
      best = candidate;
      bestDiff = diff;
    }
  }
  return best;
}

export function isValidSteppedScore(value: number): boolean {
  return STEPPED_SCALE.some((s) => Math.abs(s - value) < 1e-6);
}

export function formatScore(score: number): string {
  const snapped = snapToSteppedScale(score);
  return Number.isInteger(snapped) ? String(snapped) : snapped.toFixed(1);
}

export interface GeneratedScoreResult {
  rawAverage: number;
  snappedScore: SteppedScore;
  sourceCount: number;
  breakdown: Array<{
    key: keyof PlatformScoresInput;
    label: string;
    rawValue: number;
    max: number;
    normalizedOutOf5: number;
  }>;
}

/**
 * Converts all provided platform scores onto a 0–5 scale, averages only filled platforms,
 * and snaps the result to the custom stepped scale.
 */
export function computeFoundersCutFromPlatforms(
  scores: PlatformScoresInput
): GeneratedScoreResult | null {
  const breakdown: GeneratedScoreResult["breakdown"] = [];

  for (const cfg of PLATFORM_CONFIGS) {
    const raw = scores[cfg.key];
    if (raw === null || raw === undefined || Number.isNaN(Number(raw))) {
      continue;
    }
    const numeric = Math.max(0, Math.min(cfg.max, Number(raw)));
    const normalizedOutOf5 = (numeric / cfg.max) * 5;
    breakdown.push({
      key: cfg.key,
      label: cfg.label,
      rawValue: numeric,
      max: cfg.max,
      normalizedOutOf5: Number(normalizedOutOf5.toFixed(3)),
    });
  }

  if (breakdown.length === 0) {
    return null;
  }

  const sum = breakdown.reduce((acc, item) => acc + item.normalizedOutOf5, 0);
  const rawAverage = sum / breakdown.length;
  const snappedScore = snapToSteppedScale(rawAverage);

  return {
    rawAverage: Number(rawAverage.toFixed(3)),
    snappedScore,
    sourceCount: breakdown.length,
    breakdown,
  };
}

export type VerdictTier = "skip" | "home" | "flex" | "theater" | "premium";

export interface VerdictInfo {
  tier: VerdictTier;
  message: string;
  shortTag: string;
  accentText: string;
  badgeClass: string;
  barClass: string;
  glowClass: string;
  scoreBgClass: string;
}

/**
 * Returns true for catalog/classic movies released more than ~2 years ago that are
 * not actively in cinemas, so they display timeless home-screen verdicts instead of
 * "IMAX / 4DX" or "Skip the Ticket".
 */
export function isCatalogClassicMovie(
  type: MediaType,
  releaseYear: number,
  inTheaters = false,
  now: Date = new Date()
): boolean {
  if (type !== "MOVIE" || inTheaters) return false;
  return releaseYear > 0 && releaseYear <= now.getUTCFullYear() - 2;
}

export function getVerdict(
  score: number,
  type: MediaType,
  options?: { isClassic?: boolean }
): VerdictInfo {
  const s = snapToSteppedScale(score);
  const isClassic = Boolean(options?.isClassic && type === "MOVIE");

  if (type === "TV_SERIES") {
    if (s <= 1.7) {
      return {
        tier: "skip",
        message: "Leave It on the Shelf — Total Skip",
        shortTag: "Hard Pass",
        accentText: "text-red-400",
        badgeClass: "bg-red-700/80 text-red-50 border-red-500/75",
        barClass: "bg-red-600",
        glowClass: "shadow-red-700/30",
        scoreBgClass: "bg-red-700 text-white",
      };
    }
    if (s <= 2.7) {
      return {
        tier: "home",
        message: "Watch Only If You're Out of Shows",
        shortTag: "Optional",
        accentText: "text-orange-300",
        badgeClass: "bg-orange-500/25 text-orange-200 border-orange-400/55",
        barClass: "bg-orange-400",
        glowClass: "shadow-orange-400/25",
        scoreBgClass: "bg-orange-400 text-black",
      };
    }
    if (s <= 3.3) {
      return {
        tier: "flex",
        message: "Easy Weekend Watch — TV or Tablet Ready",
        shortTag: "Weekend Watch",
        accentText: "text-yellow-300",
        badgeClass: "bg-yellow-400/20 text-yellow-200 border-yellow-400/55",
        barClass: "bg-yellow-400",
        glowClass: "shadow-yellow-400/25",
        scoreBgClass: "bg-yellow-400 text-black",
      };
    }
    if (s <= 3.7) {
      return {
        tier: "theater",
        message: "Clear Your Schedule — Big-Screen Binge Worthy",
        shortTag: "Big TV Binge",
        accentText: "text-lime-300",
        badgeClass: "bg-lime-400/20 text-lime-200 border-lime-400/55",
        barClass: "bg-lime-400",
        glowClass: "shadow-lime-400/25",
        scoreBgClass: "bg-lime-400 text-black",
      };
    }
    return {
      tier: "premium",
      message: "Drop Everything — Binge in 4K on Your Biggest TV",
      shortTag: "4K Must-Binge",
      accentText: "text-emerald-400",
      badgeClass: "bg-emerald-800/90 text-emerald-50 border-emerald-500/75",
      barClass: "bg-gradient-to-r from-emerald-700 via-emerald-600 to-green-700",
      glowClass: "shadow-emerald-700/35",
      scoreBgClass: "bg-emerald-800 text-emerald-50 ring-1 ring-emerald-400/70",
    };
  }

  // MOVIE verdicts (Classic / Catalog vs. Recent / Theatrical)
  if (s <= 1.7) {
    return {
      tier: "skip",
      message: "Hard Pass — Protect Your Two Hours",
      shortTag: "Hard Pass",
      accentText: "text-red-400",
      badgeClass: "bg-red-700/80 text-red-50 border-red-500/75",
      barClass: "bg-red-600",
      glowClass: "shadow-red-700/30",
      scoreBgClass: "bg-red-700 text-white",
    };
  }
  if (s <= 2.7) {
    return {
      tier: "home",
      message: isClassic
        ? "Casual Couch Watch — Fine Background Pick"
        : "Skip the Ticket — Save It for Couch Night",
      shortTag: "Couch Watch",
      accentText: "text-orange-300",
      badgeClass: "bg-orange-500/25 text-orange-200 border-orange-400/55",
      barClass: "bg-orange-400",
      glowClass: "shadow-orange-400/25",
      scoreBgClass: "bg-orange-400 text-black",
    };
  }
  if (s <= 3.3) {
    return {
      tier: "flex",
      message: isClassic
        ? "Solid Movie Night — Great on Any Screen"
        : "Theater or Couch — Works Great Either Way",
      shortTag: isClassic ? "Movie Night" : "Theater / Home",
      accentText: "text-yellow-300",
      badgeClass: "bg-yellow-400/20 text-yellow-200 border-yellow-400/55",
      barClass: "bg-yellow-400",
      glowClass: "shadow-yellow-400/25",
      scoreBgClass: "bg-yellow-400 text-black",
    };
  }
  if (s <= 3.7) {
    return {
      tier: "theater",
      message: isClassic
        ? "Grab Your Popcorn — Essential Big-TV Watch"
        : "Grab Your Popcorn — Built for the Big Screen",
      shortTag: isClassic ? "Big-TV Pick" : "Big Screen",
      accentText: "text-lime-300",
      badgeClass: "bg-lime-400/20 text-lime-200 border-lime-400/55",
      barClass: "bg-lime-400",
      glowClass: "shadow-lime-400/25",
      scoreBgClass: "bg-lime-400 text-black",
    };
  }
  return {
    tier: "premium",
    message: isClassic
      ? "All-Time Must-Watch — Play It on Your Biggest Screen"
      : "Go All Out — IMAX, Dolby, 3D or 4DX Only",
    shortTag: isClassic ? "Must-Watch" : "IMAX / Dolby",
    accentText: "text-emerald-400",
    badgeClass: "bg-emerald-800/90 text-emerald-50 border-emerald-500/75",
    barClass: "bg-gradient-to-r from-emerald-700 via-emerald-600 to-green-700",
    glowClass: "shadow-emerald-700/35",
    scoreBgClass: "bg-emerald-800 text-emerald-50 ring-1 ring-emerald-400/70",
  };
}
