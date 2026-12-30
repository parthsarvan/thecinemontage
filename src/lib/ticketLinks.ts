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

function readRegionCookie(): TicketRegionCode | null {
  if (typeof document === "undefined") return null;
  try {
    const match = document.cookie.match(/(?:^|;\s*)cm_region=([^;]+)/);
    const val = match?.[1]?.trim().toUpperCase();
    if (val === "US" || val === "IN" || val === "GB" || val === "GLOBAL") {
      return val;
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
  const fromCookie = readRegionCookie();
  if (fromCookie) return fromCookie;
  try {
    const saved = window.localStorage.getItem("cm_ticket_region");
    if (saved === "US" || saved === "IN" || saved === "GB" || saved === "GLOBAL") {
      return saved;
    }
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

export function saveTicketRegion(region: TicketRegionCode) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem("cm_ticket_region", region);
  } catch {
    // ignore
  }
  try {
    document.cookie = `cm_region=${region}; path=/; max-age=31536000; SameSite=Lax`;
  } catch {
    // ignore
  }
}

/**
 * Generates clean, natural Google showtime & official cinema partner links by region
 * (triggers Google's rich ticket/venue cards without Cloudflare WAF blocks or stale site: misses).
 */
export function buildTicketLinks(
  title: string,
  releaseYear: number,
  region: TicketRegionCode
): TicketPartnerLink[] {
  const cleanTitle = title.trim();
  const qShowtimes = encodeURIComponent(`${cleanTitle} ${releaseYear} showtimes tickets`);

  if (region === "US") {
    return [
      {
        id: "google-us",
        label: "Find US Showtimes",
        shortLabel: "Showtimes",
        url: `https://www.google.com/search?q=${encodeURIComponent(`"${cleanTitle}" ${releaseYear} US movie showtimes tickets`)}`,
        primary: true,
      },
      {
        id: "fandango",
        label: "Fandango",
        shortLabel: "Fandango",
        url: `https://www.google.com/search?q=${encodeURIComponent(`"${cleanTitle}" Fandango movie tickets`)}`,
      },
      {
        id: "amc",
        label: "AMC Theatres",
        shortLabel: "AMC",
        url: `https://www.google.com/search?q=${encodeURIComponent(`"${cleanTitle}" AMC Theatres showtimes tickets`)}`,
      },
      {
        id: "regal",
        label: "Regal Cinemas",
        shortLabel: "Regal",
        url: `https://www.google.com/search?q=${encodeURIComponent(`"${cleanTitle}" Regal Cinemas showtimes tickets`)}`,
      },
      {
        id: "cinemark",
        label: "Cinemark",
        shortLabel: "Cinemark",
        url: `https://www.google.com/search?q=${encodeURIComponent(`"${cleanTitle}" Cinemark showtimes tickets`)}`,
      },
    ];
  }

  if (region === "IN") {
    return [
      {
        id: "google-in",
        label: "Find India Showtimes",
        shortLabel: "Showtimes",
        url: `https://www.google.com/search?q=${encodeURIComponent(`"${cleanTitle}" ${releaseYear} India movie showtimes tickets`)}`,
        primary: true,
      },
      {
        id: "bookmyshow",
        label: "BookMyShow",
        shortLabel: "BookMyShow",
        url: `https://www.google.com/search?q=${encodeURIComponent(`"${cleanTitle}" BookMyShow movie tickets India`)}`,
      },
      {
        id: "pvr",
        label: "PVR Cinemas",
        shortLabel: "PVR",
        url: `https://www.google.com/search?q=${encodeURIComponent(`"${cleanTitle}" PVR Cinemas movie tickets India`)}`,
      },
      {
        id: "inox",
        label: "INOX",
        shortLabel: "INOX",
        url: `https://www.google.com/search?q=${encodeURIComponent(`"${cleanTitle}" INOX movie tickets India`)}`,
      },
    ];
  }

  if (region === "GB") {
    return [
      {
        id: "google-uk",
        label: "Find UK Showtimes",
        shortLabel: "UK Showtimes",
        url: `https://www.google.com/search?q=${encodeURIComponent(`"${cleanTitle}" UK cinema showtimes tickets`)}`,
        primary: true,
      },
      {
        id: "odeon",
        label: "ODEON",
        shortLabel: "ODEON",
        url: `https://www.google.com/search?q=${encodeURIComponent(`"${cleanTitle}" ODEON cinema UK tickets`)}`,
      },
      {
        id: "vue",
        label: "Vue Cinemas",
        shortLabel: "Vue",
        url: `https://www.google.com/search?q=${encodeURIComponent(`"${cleanTitle}" Vue cinema UK tickets`)}`,
      },
      {
        id: "cineworld",
        label: "Cineworld",
        shortLabel: "Cineworld",
        url: `https://www.google.com/search?q=${encodeURIComponent(`"${cleanTitle}" Cineworld UK tickets`)}`,
      },
    ];
  }

  return [
    {
      id: "google-global",
      label: "Find Showtimes & Tickets",
      shortLabel: "Find Showtimes",
      url: `https://www.google.com/search?q=${qShowtimes}`,
      primary: true,
    },
    {
      id: "fandango",
      label: "Fandango (US)",
      shortLabel: "Fandango",
      url: `https://www.google.com/search?q=${encodeURIComponent(`"${cleanTitle}" Fandango movie tickets`)}`,
    },
    {
      id: "bookmyshow",
      label: "BookMyShow (IN)",
      shortLabel: "BookMyShow",
      url: `https://www.google.com/search?q=${encodeURIComponent(`"${cleanTitle}" BookMyShow movie tickets India`)}`,
    },
  ];
}
