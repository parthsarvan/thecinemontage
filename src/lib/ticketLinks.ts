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

export function detectDefaultTicketRegion(): TicketRegionCode {
  if (typeof window === "undefined") return "US";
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
    if (tz.includes("London") || lang.endsWith("-GB")) {
      return "GB";
    }
    if (tz.startsWith("America/")) {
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
}

/**
 * Generates clean, direct, zero-scraping outbound showtime & ticket booking links
 * for official cinema/ticketing partners by region (ready for 1-line affiliate swap later).
 */
export function buildTicketLinks(
  title: string,
  releaseYear: number,
  region: TicketRegionCode
): TicketPartnerLink[] {
  const cleanTitle = title.trim();
  const qSimple = encodeURIComponent(cleanTitle);
  const qShowtimes = encodeURIComponent(`${cleanTitle} ${releaseYear} showtimes tickets`);

  if (region === "US") {
    return [
      {
        id: "fandango",
        label: "Book on Fandango",
        shortLabel: "Fandango",
        url: `https://www.fandango.com/search?q=${qSimple}`,
        primary: true,
      },
      {
        id: "atom",
        label: "Atom Tickets",
        shortLabel: "Atom",
        url: `https://www.atomtickets.com/search?q=${qSimple}`,
      },
      {
        id: "google-showtimes",
        label: "Local Showtimes",
        shortLabel: "Showtimes",
        url: `https://www.google.com/search?q=${qShowtimes}`,
      },
    ];
  }

  if (region === "IN") {
    return [
      {
        id: "bookmyshow",
        label: "Book on BookMyShow",
        shortLabel: "BookMyShow",
        url: `https://in.bookmyshow.com/explore/movies?q=${qSimple}`,
        primary: true,
      },
      {
        id: "district",
        label: "Google / District",
        shortLabel: "District",
        url: `https://www.google.com/search?q=${encodeURIComponent(`${cleanTitle} tickets bookmyshow district pvr`)}`,
      },
      {
        id: "google-showtimes",
        label: "Local Showtimes",
        shortLabel: "Showtimes",
        url: `https://www.google.com/search?q=${qShowtimes}`,
      },
    ];
  }

  if (region === "GB") {
    return [
      {
        id: "google-uk",
        label: "Find UK Showtimes",
        shortLabel: "Showtimes",
        url: `https://www.google.com/search?q=${encodeURIComponent(`${cleanTitle} UK cinema showtimes tickets`)}`,
        primary: true,
      },
      {
        id: "odeon",
        label: "ODEON",
        shortLabel: "ODEON",
        url: `https://www.odeon.co.uk/films/?search=${qSimple}`,
      },
      {
        id: "vue",
        label: "Vue Cinemas",
        shortLabel: "Vue",
        url: `https://www.myvue.com/search?q=${qSimple}`,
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
      url: `https://www.fandango.com/search?q=${qSimple}`,
    },
    {
      id: "bookmyshow",
      label: "BookMyShow (IN)",
      shortLabel: "BookMyShow",
      url: `https://in.bookmyshow.com/explore/movies?q=${qSimple}`,
    },
  ];
}
