export type TicketRegionCode = "US" | "IN" | "GB" | "GLOBAL";

export interface TicketPartnerLink {
  id: string;
  label: string;
  shortLabel: string;
  url: string;
  primary?: boolean;
}

export const TICKET_REGION_OPTIONS: Array<{
  code: TicketRegionCode;
  label: string;
  shortLabel: string;
  tmdbRegions: string[];
}> = [
  { code: "US", label: "United States", shortLabel: "US", tmdbRegions: ["US"] },
  { code: "IN", label: "India", shortLabel: "India", tmdbRegions: ["IN"] },
  { code: "GB", label: "United Kingdom", shortLabel: "UK", tmdbRegions: ["GB"] },
  {
    code: "GLOBAL",
    label: "All Regions / Global",
    shortLabel: "Global",
    tmdbRegions: [],
  },
];

const SESSION_REGION_KEY = "cm_ticket_region_session";

function clearLegacyPersistentRegion() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem("cm_ticket_region");
  } catch {
    // ignore
  }
  try {
    if (document.cookie.includes("cm_region=")) {
      document.cookie = "cm_region=; path=/; max-age=0; SameSite=Lax";
    }
  } catch {
    // ignore
  }
}

function readSessionTicketRegion(): TicketRegionCode | null {
  if (typeof window === "undefined") return null;
  try {
    const saved = window.sessionStorage
      .getItem(SESSION_REGION_KEY)
      ?.trim()
      .toUpperCase();
    if (saved === "US" || saved === "IN" || saved === "GB" || saved === "GLOBAL") {
      return saved;
    }
  } catch {
    // ignore
  }
  return null;
}

const US_TIMEZONE_PREFIXES = [
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Phoenix",
  "America/Anchorage",
  "America/Detroit",
  "America/Boise",
  "America/Juneau",
  "America/Indiana/",
  "America/Kentucky/",
  "America/North_Dakota/",
  "Pacific/Honolulu",
  "US/",
];

export function detectDefaultTicketRegion(): TicketRegionCode {
  if (typeof window === "undefined") return "GLOBAL";
  clearLegacyPersistentRegion();
  const fromSession = readSessionTicketRegion();
  if (fromSession) return fromSession;
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    const lang = navigator.language || "";
    if (tz.includes("Kolkata") || tz.includes("Calcutta") || lang.endsWith("-IN")) {
      return "IN";
    }
    if (
      tz === "Europe/London" ||
      tz === "Europe/Belfast" ||
      tz === "GB" ||
      lang.endsWith("-GB")
    ) {
      return "GB";
    }
    if (US_TIMEZONE_PREFIXES.some((prefix) => tz.startsWith(prefix))) {
      return "US";
    }
  } catch {
    // ignore
  }
  return "GLOBAL";
}

/**
 * Resolves the active ticketing region on the client:
 * 1. In-tab manual override (`sessionStorage`) if the user switched regions in this tab
 * 2. Live Cloudflare geolocation region from SSR (`serverGeoRegion`) on every brand-new tab
 * 3. Browser timezone / locale fallback (for local dev or iCloud Private Relay)
 */
export function resolveClientTicketRegion(
  serverGeoRegion?: TicketRegionCode | null
): TicketRegionCode {
  clearLegacyPersistentRegion();
  const fromSession = readSessionTicketRegion();
  if (fromSession) return fromSession;
  if (serverGeoRegion) return serverGeoRegion;
  return detectDefaultTicketRegion();
}

export function saveTicketRegion(region: TicketRegionCode) {
  if (typeof window === "undefined") return;
  clearLegacyPersistentRegion();
  try {
    window.sessionStorage.setItem(SESSION_REGION_KEY, region);
  } catch {
    // ignore
  }
}

/**
 * Hybrid theater links by region:
 * - Row 1 (primary): Google live local showtimes search for the specific movie
 * - Row 2 (secondary): Direct official cinema chain websites so users can pick
 *   their theater, sign in to memberships (AMC Stubs, Limitless, BookMyShow), and book cleanly.
 */
export function buildTicketLinks(
  title: string,
  releaseYear: number,
  region: TicketRegionCode
): TicketPartnerLink[] {
  const cleanTitle = title.trim();
  // Natural unquoted "<Movie Title> movie showtimes near me" reliably triggers Google's
  // interactive local Showtimes widget — even for short or ambiguous titles like "King" or "INK".
  const qShowtimes = encodeURIComponent(`${cleanTitle} movie showtimes near me`);

  if (region === "US") {
    return [
      {
        id: "google-us",
        label: "Search US Showtimes",
        shortLabel: "US Showtimes",
        url: `https://www.google.com/search?q=${qShowtimes}`,
        primary: true,
      },
      {
        id: "fandango",
        label: "Fandango",
        shortLabel: "Fandango",
        url: "https://www.fandango.com/",
      },
      {
        id: "atom",
        label: "Atom Tickets",
        shortLabel: "Atom",
        url: "https://www.atomtickets.com/",
      },
      {
        id: "amc",
        label: "AMC Theatres",
        shortLabel: "AMC",
        url: "https://www.amctheatres.com/",
      },
      {
        id: "regal",
        label: "Regal Cinemas",
        shortLabel: "Regal",
        url: "https://www.regmovies.com/",
      },
      {
        id: "cinemark",
        label: "Cinemark",
        shortLabel: "Cinemark",
        url: "https://www.cinemark.com/",
      },
    ];
  }

  if (region === "IN") {
    return [
      {
        id: "google-in",
        label: "Search India Showtimes",
        shortLabel: "India Showtimes",
        url: `https://www.google.com/search?q=${qShowtimes}`,
        primary: true,
      },
      {
        id: "bookmyshow",
        label: "BookMyShow",
        shortLabel: "BookMyShow",
        url: "https://in.bookmyshow.com/",
      },
      {
        id: "district",
        label: "District",
        shortLabel: "District",
        url: "https://www.district.in/movies",
      },
      {
        id: "pvr-inox",
        label: "PVR INOX",
        shortLabel: "PVR INOX",
        url: "https://www.pvrcinemas.com/",
      },
    ];
  }

  if (region === "GB") {
    return [
      {
        id: "google-uk",
        label: "Search UK Showtimes",
        shortLabel: "UK Showtimes",
        url: `https://www.google.com/search?q=${qShowtimes}`,
        primary: true,
      },
      {
        id: "odeon",
        label: "ODEON",
        shortLabel: "ODEON",
        url: "https://www.odeon.co.uk/",
      },
      {
        id: "vue",
        label: "Vue Cinemas",
        shortLabel: "Vue",
        url: "https://www.myvue.com/",
      },
      {
        id: "cineworld",
        label: "Cineworld",
        shortLabel: "Cineworld",
        url: "https://www.cineworld.co.uk/",
      },
    ];
  }

  return [
    {
      id: "google-global",
      label: "Search Local Showtimes",
      shortLabel: "Local Showtimes",
      url: `https://www.google.com/search?q=${qShowtimes}`,
      primary: true,
    },
    {
      id: "fandango",
      label: "Fandango (US)",
      shortLabel: "Fandango",
      url: "https://www.fandango.com/",
    },
    {
      id: "bookmyshow",
      label: "BookMyShow (IN)",
      shortLabel: "BookMyShow",
      url: "https://in.bookmyshow.com/",
    },
    {
      id: "odeon",
      label: "ODEON (UK)",
      shortLabel: "ODEON",
      url: "https://www.odeon.co.uk/",
    },
  ];
}
