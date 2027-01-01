export type CountryRegionCode =
  | "US"
  | "GB"
  | "IN"
  | "CA"
  | "AU"
  | "NZ"
  | "IE"
  | "FR"
  | "DE"
  | "ES"
  | "IT"
  | "NL"
  | "SE"
  | "JP"
  | "KR"
  | "SG"
  | "AE"
  | "MX"
  | "BR"
  | "ZA";

export type TicketRegionCode = CountryRegionCode | "GLOBAL";

export interface TicketPartnerLink {
  id: string;
  label: string;
  shortLabel: string;
  url: string;
  primary?: boolean;
}

export interface TicketRegionOption {
  code: TicketRegionCode;
  label: string;
  shortLabel: string;
  flag: string;
  tmdbRegions: string[];
}

export const TICKET_REGION_OPTIONS: TicketRegionOption[] = [
  { code: "US", label: "United States", shortLabel: "US", flag: "🇺🇸", tmdbRegions: ["US"] },
  { code: "GB", label: "United Kingdom", shortLabel: "UK", flag: "🇬🇧", tmdbRegions: ["GB"] },
  { code: "IN", label: "India", shortLabel: "India", flag: "🇮🇳", tmdbRegions: ["IN"] },
  { code: "CA", label: "Canada", shortLabel: "Canada", flag: "🇨🇦", tmdbRegions: ["CA"] },
  { code: "AU", label: "Australia", shortLabel: "Australia", flag: "🇦🇺", tmdbRegions: ["AU"] },
  { code: "NZ", label: "New Zealand", shortLabel: "New Zealand", flag: "🇳🇿", tmdbRegions: ["NZ"] },
  { code: "IE", label: "Ireland", shortLabel: "Ireland", flag: "🇮🇪", tmdbRegions: ["IE"] },
  { code: "FR", label: "France", shortLabel: "France", flag: "🇫🇷", tmdbRegions: ["FR"] },
  { code: "DE", label: "Germany", shortLabel: "Germany", flag: "🇩🇪", tmdbRegions: ["DE"] },
  { code: "ES", label: "Spain", shortLabel: "Spain", flag: "🇪🇸", tmdbRegions: ["ES"] },
  { code: "IT", label: "Italy", shortLabel: "Italy", flag: "🇮🇹", tmdbRegions: ["IT"] },
  { code: "NL", label: "Netherlands", shortLabel: "Netherlands", flag: "🇳🇱", tmdbRegions: ["NL"] },
  { code: "SE", label: "Sweden", shortLabel: "Sweden", flag: "🇸🇪", tmdbRegions: ["SE"] },
  { code: "JP", label: "Japan", shortLabel: "Japan", flag: "🇯🇵", tmdbRegions: ["JP"] },
  { code: "KR", label: "South Korea", shortLabel: "South Korea", flag: "🇰🇷", tmdbRegions: ["KR"] },
  { code: "SG", label: "Singapore", shortLabel: "Singapore", flag: "🇸🇬", tmdbRegions: ["SG"] },
  { code: "AE", label: "United Arab Emirates", shortLabel: "UAE", flag: "🇦🇪", tmdbRegions: ["AE"] },
  { code: "MX", label: "Mexico", shortLabel: "Mexico", flag: "🇲🇽", tmdbRegions: ["MX"] },
  { code: "BR", label: "Brazil", shortLabel: "Brazil", flag: "🇧🇷", tmdbRegions: ["BR"] },
  { code: "ZA", label: "South Africa", shortLabel: "South Africa", flag: "🇿🇦", tmdbRegions: ["ZA"] },
  { code: "GLOBAL", label: "Global (All Markets)", shortLabel: "Global", flag: "🌍", tmdbRegions: [] },
];

export const SUPPORTED_COUNTRY_CODES: CountryRegionCode[] = TICKET_REGION_OPTIONS
  .map((o) => o.code)
  .filter((c): c is CountryRegionCode => c !== "GLOBAL");

const VALID_REGION_SET = new Set<string>(TICKET_REGION_OPTIONS.map((o) => o.code));

export function isValidTicketRegionCode(code: string): code is TicketRegionCode {
  return VALID_REGION_SET.has(code);
}

export function getTicketRegionOption(code: TicketRegionCode): TicketRegionOption {
  return (
    TICKET_REGION_OPTIONS.find((o) => o.code === code) ??
    TICKET_REGION_OPTIONS[TICKET_REGION_OPTIONS.length - 1]
  );
}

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
    if (saved && isValidTicketRegionCode(saved)) {
      return saved;
    }
  } catch {
    // ignore
  }
  return null;
}

const TIMEZONE_TO_REGION: Array<{ prefixes: string[]; code: CountryRegionCode }> = [
  { prefixes: ["Asia/Kolkata", "Asia/Calcutta"], code: "IN" },
  { prefixes: ["Europe/London", "Europe/Belfast", "GB"], code: "GB" },
  { prefixes: ["Europe/Dublin"], code: "IE" },
  { prefixes: ["Europe/Paris"], code: "FR" },
  { prefixes: ["Europe/Berlin", "Europe/Busingen"], code: "DE" },
  { prefixes: ["Europe/Madrid", "Atlantic/Canary", "Africa/Ceuta"], code: "ES" },
  { prefixes: ["Europe/Rome"], code: "IT" },
  { prefixes: ["Europe/Amsterdam"], code: "NL" },
  { prefixes: ["Europe/Stockholm"], code: "SE" },
  { prefixes: ["Asia/Tokyo"], code: "JP" },
  { prefixes: ["Asia/Seoul"], code: "KR" },
  { prefixes: ["Asia/Singapore"], code: "SG" },
  { prefixes: ["Asia/Dubai"], code: "AE" },
  { prefixes: ["Australia/"], code: "AU" },
  { prefixes: ["Pacific/Auckland", "Pacific/Chatham"], code: "NZ" },
  { prefixes: ["Africa/Johannesburg"], code: "ZA" },
  {
    prefixes: [
      "America/Toronto",
      "America/Vancouver",
      "America/Montreal",
      "America/Edmonton",
      "America/Winnipeg",
      "America/Halifax",
      "America/St_Johns",
      "America/Regina",
      "Canada/",
    ],
    code: "CA",
  },
  {
    prefixes: [
      "America/Mexico_City",
      "America/Monterrey",
      "America/Tijuana",
      "America/Cancun",
      "America/Merida",
      "America/Chihuahua",
      "Mexico/",
    ],
    code: "MX",
  },
  {
    prefixes: [
      "America/Sao_Paulo",
      "America/Fortaleza",
      "America/Recife",
      "America/Bahia",
      "America/Manaus",
      "America/Belem",
      "Brazil/",
    ],
    code: "BR",
  },
  {
    prefixes: [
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
    ],
    code: "US",
  },
];

export function detectDefaultTicketRegion(): TicketRegionCode {
  if (typeof window === "undefined") return "GLOBAL";
  clearLegacyPersistentRegion();
  const fromSession = readSessionTicketRegion();
  if (fromSession) return fromSession;
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    for (const rule of TIMEZONE_TO_REGION) {
      if (rule.prefixes.some((p) => tz === p || tz.startsWith(p))) {
        return rule.code;
      }
    }
    const lang = (navigator.language || "").toUpperCase();
    const parts = lang.split(/[-_]/);
    const regionPart = parts.length >= 2 ? parts[parts.length - 1] : "";
    if (regionPart && isValidTicketRegionCode(regionPart) && regionPart !== "GLOBAL") {
      return regionPart;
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
 * 3. Browser timezone / locale fallback (for local dev or privacy relays)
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

const REGION_CINEMA_CHAINS: Record<
  CountryRegionCode,
  Array<{ id: string; label: string; shortLabel: string; url: string }>
> = {
  US: [
    { id: "fandango", label: "Fandango", shortLabel: "Fandango", url: "https://www.fandango.com/" },
    { id: "atom", label: "Atom Tickets", shortLabel: "Atom", url: "https://www.atomtickets.com/" },
    { id: "amc", label: "AMC Theatres", shortLabel: "AMC", url: "https://www.amctheatres.com/" },
    { id: "regal", label: "Regal Cinemas", shortLabel: "Regal", url: "https://www.regmovies.com/" },
    { id: "cinemark", label: "Cinemark", shortLabel: "Cinemark", url: "https://www.cinemark.com/" },
  ],
  IN: [
    { id: "bookmyshow", label: "BookMyShow", shortLabel: "BookMyShow", url: "https://in.bookmyshow.com/" },
    { id: "district", label: "District", shortLabel: "District", url: "https://www.district.in/movies" },
    { id: "pvr-inox", label: "PVR INOX", shortLabel: "PVR INOX", url: "https://www.pvrcinemas.com/" },
  ],
  GB: [
    { id: "odeon", label: "ODEON", shortLabel: "ODEON", url: "https://www.odeon.co.uk/" },
    { id: "vue", label: "Vue Cinemas", shortLabel: "Vue", url: "https://www.myvue.com/" },
    { id: "cineworld", label: "Cineworld", shortLabel: "Cineworld", url: "https://www.cineworld.co.uk/" },
  ],
  CA: [
    { id: "cineplex", label: "Cineplex", shortLabel: "Cineplex", url: "https://www.cineplex.com/" },
    { id: "landmark", label: "Landmark Cinemas", shortLabel: "Landmark", url: "https://www.landmarkcinemas.com/" },
  ],
  AU: [
    { id: "event-au", label: "Event Cinemas", shortLabel: "Event", url: "https://www.eventcinemas.com.au/" },
    { id: "hoyts-au", label: "HOYTS", shortLabel: "HOYTS", url: "https://www.hoyts.com.au/" },
    { id: "village-au", label: "Village Cinemas", shortLabel: "Village", url: "https://villagecinemas.com.au/" },
  ],
  NZ: [
    { id: "event-nz", label: "Event Cinemas NZ", shortLabel: "Event NZ", url: "https://www.eventcinemas.co.nz/" },
    { id: "hoyts-nz", label: "HOYTS NZ", shortLabel: "HOYTS NZ", url: "https://www.hoyts.co.nz/" },
  ],
  IE: [
    { id: "odeon-ie", label: "ODEON Ireland", shortLabel: "ODEON", url: "https://www.odeoncinemas.ie/" },
    { id: "omniplex", label: "Omniplex", shortLabel: "Omniplex", url: "https://www.omniplex.ie/" },
    { id: "cineworld-ie", label: "Cineworld Dublin", shortLabel: "Cineworld", url: "https://www.cineworld.ie/" },
  ],
  FR: [
    { id: "pathe-fr", label: "Pathé", shortLabel: "Pathé", url: "https://www.pathe.fr/" },
    { id: "ugc-fr", label: "UGC", shortLabel: "UGC", url: "https://www.ugc.fr/" },
  ],
  DE: [
    { id: "cinemaxx", label: "CinemaxX", shortLabel: "CinemaxX", url: "https://www.cinemaxx.de/" },
    { id: "cinestar", label: "CineStar", shortLabel: "CineStar", url: "https://www.cinestar.de/" },
  ],
  ES: [
    { id: "cinesa", label: "Cinesa", shortLabel: "Cinesa", url: "https://www.cinesa.es/" },
    { id: "yelmo", label: "Cine Yelmo", shortLabel: "Yelmo", url: "https://www.yelmocines.es/" },
  ],
  IT: [
    { id: "uci-it", label: "UCI Cinemas", shortLabel: "UCI", url: "https://www.ucicinemas.it/" },
    { id: "thespace", label: "The Space Cinema", shortLabel: "The Space", url: "https://www.thespacecinema.it/" },
  ],
  NL: [
    { id: "pathe-nl", label: "Pathé NL", shortLabel: "Pathé", url: "https://www.pathe.nl/" },
    { id: "vue-nl", label: "Vue NL", shortLabel: "Vue", url: "https://www.vuecinemas.nl/" },
  ],
  SE: [
    { id: "filmstaden", label: "Filmstaden", shortLabel: "Filmstaden", url: "https://www.filmstaden.se/" },
  ],
  JP: [
    { id: "toho", label: "TOHO Cinemas", shortLabel: "TOHO", url: "https://www.tohotheater.jp/" },
  ],
  KR: [
    { id: "cgv", label: "CGV", shortLabel: "CGV", url: "https://www.cgv.co.kr/" },
    { id: "megabox", label: "Megabox", shortLabel: "Megabox", url: "https://www.megabox.co.kr/" },
  ],
  SG: [
    { id: "gv-sg", label: "Golden Village", shortLabel: "Golden Village", url: "https://www.gv.com.sg/" },
    { id: "shaw-sg", label: "Shaw Theatres", shortLabel: "Shaw", url: "https://www.shaw.sg/" },
  ],
  AE: [
    { id: "vox-ae", label: "VOX Cinemas", shortLabel: "VOX", url: "https://uae.voxcinemas.com/" },
    { id: "reel-ae", label: "Reel Cinemas", shortLabel: "Reel", url: "https://reelcinemas.com/" },
  ],
  MX: [
    { id: "cinepolis", label: "Cinépolis", shortLabel: "Cinépolis", url: "https://cinepolis.com/" },
    { id: "cinemex", label: "Cinemex", shortLabel: "Cinemex", url: "https://cinemex.com/" },
  ],
  BR: [
    { id: "ingresso", label: "Ingresso.com", shortLabel: "Ingresso", url: "https://www.ingresso.com/" },
    { id: "cinemark-br", label: "Cinemark Brasil", shortLabel: "Cinemark", url: "https://www.cinemark.com.br/" },
  ],
  ZA: [
    { id: "sterkinekor", label: "Ster-Kinekor", shortLabel: "Ster-Kinekor", url: "https://www.sterkinekor.com/" },
    { id: "numetro", label: "Nu Metro", shortLabel: "Nu Metro", url: "https://numetro.co.za/" },
  ],
};

/**
 * Hybrid theater links by region:
 * - Row 1 (primary): Google live local showtimes search for the specific movie
 * - Row 2 (secondary): Direct official cinema chain websites for the chosen country
 */
export function buildTicketLinks(
  title: string,
  _releaseYear: number,
  region: TicketRegionCode
): TicketPartnerLink[] {
  const cleanTitle = title.trim();
  const meta = getTicketRegionOption(region);
  const qShowtimes = encodeURIComponent(`${cleanTitle} movie showtimes near me`);

  if (region !== "GLOBAL") {
    const chains = REGION_CINEMA_CHAINS[region] ?? [];
    return [
      {
        id: `google-${region.toLowerCase()}`,
        label: `Search ${meta.shortLabel} Showtimes`,
        shortLabel: `${meta.shortLabel} Showtimes`,
        url: `https://www.google.com/search?q=${qShowtimes}`,
        primary: true,
      },
      ...chains,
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
