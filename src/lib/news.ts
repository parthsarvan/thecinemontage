import { prisma } from "./prisma";
import { extractPublicCriticUrls, withCriticReferralUtm } from "./critics";
import { getVerdict, shouldUseHomeMovieVerdict } from "./scoring";

export type NewsCategoryKey =
  | "ALL"
  | "TV_STREAMING"
  | "HOLLYWOOD"
  | "BOLLYWOOD"
  | "ASIAN"
  | "WORLDWIDE"
  | "PARTNER_OUTLETS";

export type ConcreteNewsCategory = Exclude<NewsCategoryKey, "ALL">;

export type NewsTopicTag =
  | "Review"
  | "Trailer"
  | "Box Office"
  | "Awards"
  | "Casting"
  | "Renewal"
  | "Scoop";

export interface NewsCategoryMeta {
  key: NewsCategoryKey;
  label: string;
  shortLabel: string;
  description: string;
}

export const NEWS_CATEGORIES: NewsCategoryMeta[] = [
  {
    key: "ALL",
    label: "Top Stories",
    shortLabel: "Top Stories",
    description:
      "Latest global film, TV, streaming, and Approved Critic headlines",
  },
  {
    key: "TV_STREAMING",
    label: "TV & Streaming",
    shortLabel: "TV & Streaming",
    description: "Series renewals, streaming drops, and television coverage",
  },
  {
    key: "HOLLYWOOD",
    label: "Hollywood",
    shortLabel: "Hollywood",
    description: "Box office, studio slates, awards, and theatrical releases",
  },
  {
    key: "BOLLYWOOD",
    label: "Bollywood",
    shortLabel: "Bollywood",
    description:
      "Hindi and South Indian cinema, box office, and Indian streaming releases",
  },
  {
    key: "ASIAN",
    label: "Asian",
    shortLabel: "Asian",
    description:
      "Korean, Japanese, anime, Chinese, Hong Kong, and Southeast Asian cinema & TV",
  },
  {
    key: "WORLDWIDE",
    label: "World Wide",
    shortLabel: "World Wide",
    description:
      "European, UK, Latin American, and international festival cinema",
  },
  {
    key: "PARTNER_OUTLETS",
    label: "Partner Outlets",
    shortLabel: "Partner Outlets",
    description:
      "Fresh dispatches from Approved Critics on theCineMontage",
  },
];

export const VALID_NEWS_CATEGORIES = new Set<NewsCategoryKey>(
  NEWS_CATEGORIES.map((c) => c.key)
);

interface RssNewsFeedConfig {
  id: string;
  sourceName: string;
  sourceHost: string;
  url: string;
  category: ConcreteNewsCategory;
  maxItems: number;
  /** Optional keyword gate for general feeds */
  requireCinemaKeywords?: boolean;
  /** Strictly require Indian/Bollywood/South cinema relevance (for multi-region feeds under Bollywood) */
  requireIndiaKeywords?: boolean;
  /** Strictly exclude Indian/Bollywood stories (used on Asian tab since Bollywood is separate) */
  excludeIndia?: boolean;
}

export const NEWS_RSS_FEEDS: RssNewsFeedConfig[] = [
  // 1. TV & Streaming
  {
    id: "variety-tv",
    sourceName: "Variety",
    sourceHost: "variety.com",
    url: "https://variety.com/v/tv/feed/",
    category: "TV_STREAMING",
    maxItems: 12,
  },
  {
    id: "deadline-tv",
    sourceName: "Deadline",
    sourceHost: "deadline.com",
    url: "https://deadline.com/v/tv/feed/",
    category: "TV_STREAMING",
    maxItems: 12,
  },
  {
    id: "thr-tv",
    sourceName: "The Hollywood Reporter",
    sourceHost: "hollywoodreporter.com",
    url: "https://www.hollywoodreporter.com/c/tv/feed/",
    category: "TV_STREAMING",
    maxItems: 10,
  },
  {
    id: "tvline",
    sourceName: "TVLine",
    sourceHost: "tvline.com",
    url: "https://tvline.com/feed/",
    category: "TV_STREAMING",
    maxItems: 12,
  },
  {
    id: "vulture",
    sourceName: "Vulture",
    sourceHost: "vulture.com",
    url: "https://feeds.feedburner.com/nymag/vulture",
    category: "TV_STREAMING",
    maxItems: 10,
    requireCinemaKeywords: true,
  },
  {
    id: "ign-tv",
    sourceName: "IGN",
    sourceHost: "ign.com",
    url: "https://feeds.feedburner.com/ign/tv-articles",
    category: "TV_STREAMING",
    maxItems: 10,
  },

  // 2. Hollywood
  {
    id: "variety-film",
    sourceName: "Variety",
    sourceHost: "variety.com",
    url: "https://variety.com/v/film/feed/",
    category: "HOLLYWOOD",
    maxItems: 12,
  },
  {
    id: "deadline-film",
    sourceName: "Deadline",
    sourceHost: "deadline.com",
    url: "https://deadline.com/v/film/feed/",
    category: "HOLLYWOOD",
    maxItems: 12,
  },
  {
    id: "thr-movies",
    sourceName: "The Hollywood Reporter",
    sourceHost: "hollywoodreporter.com",
    url: "https://www.hollywoodreporter.com/c/movies/feed/",
    category: "HOLLYWOOD",
    maxItems: 10,
  },
  {
    id: "thewrap",
    sourceName: "TheWrap",
    sourceHost: "thewrap.com",
    url: "https://www.thewrap.com/feed/",
    category: "HOLLYWOOD",
    maxItems: 10,
    requireCinemaKeywords: true,
  },
  {
    id: "indiewire-film",
    sourceName: "IndieWire",
    sourceHost: "indiewire.com",
    url: "https://www.indiewire.com/feed/",
    category: "HOLLYWOOD",
    maxItems: 10,
  },
  {
    id: "collider",
    sourceName: "Collider",
    sourceHost: "collider.com",
    url: "https://collider.com/feed/",
    category: "HOLLYWOOD",
    maxItems: 10,
    requireCinemaKeywords: true,
  },
  {
    id: "screenrant",
    sourceName: "Screen Rant",
    sourceHost: "screenrant.com",
    url: "https://screenrant.com/feed/",
    category: "HOLLYWOOD",
    maxItems: 10,
    requireCinemaKeywords: true,
  },
  {
    id: "slashfilm",
    sourceName: "/Film",
    sourceHost: "slashfilm.com",
    url: "https://www.slashfilm.com/feed/",
    category: "HOLLYWOOD",
    maxItems: 10,
  },
  {
    id: "ign-movies",
    sourceName: "IGN",
    sourceHost: "ign.com",
    url: "https://feeds.feedburner.com/ign/movies-articles",
    category: "HOLLYWOOD",
    maxItems: 10,
  },
  {
    id: "joblo",
    sourceName: "JoBlo",
    sourceHost: "joblo.com",
    url: "https://www.joblo.com/feed/",
    category: "HOLLYWOOD",
    maxItems: 10,
  },

  // 3. Bollywood (Hindi + South Indian / Regional Cinema)
  {
    id: "bollywood-hungama",
    sourceName: "Bollywood Hungama",
    sourceHost: "bollywoodhungama.com",
    url: "https://www.bollywoodhungama.com/feed/",
    category: "BOLLYWOOD",
    maxItems: 14,
  },
  {
    id: "ie-bollywood",
    sourceName: "The Indian Express",
    sourceHost: "indianexpress.com",
    url: "https://indianexpress.com/section/entertainment/bollywood/feed/",
    category: "BOLLYWOOD",
    maxItems: 10,
  },
  {
    id: "ie-regional",
    sourceName: "The Indian Express",
    sourceHost: "indianexpress.com",
    url: "https://indianexpress.com/section/entertainment/regional/feed/",
    category: "BOLLYWOOD",
    maxItems: 10,
  },
  {
    id: "ht-bollywood",
    sourceName: "Hindustan Times",
    sourceHost: "hindustantimes.com",
    url: "https://www.hindustantimes.com/feeds/rss/entertainment/bollywood/rssfeed.xml",
    category: "BOLLYWOOD",
    maxItems: 12,
    requireCinemaKeywords: true,
  },
  {
    id: "ht-tamil",
    sourceName: "Hindustan Times",
    sourceHost: "hindustantimes.com",
    url: "https://www.hindustantimes.com/feeds/rss/entertainment/tamil-cinema/rssfeed.xml",
    category: "BOLLYWOOD",
    maxItems: 6,
  },
  {
    id: "ht-telugu",
    sourceName: "Hindustan Times",
    sourceHost: "hindustantimes.com",
    url: "https://www.hindustantimes.com/feeds/rss/entertainment/telugu-cinema/rssfeed.xml",
    category: "BOLLYWOOD",
    maxItems: 6,
  },
  {
    id: "toi-entertainment",
    sourceName: "Times of India",
    sourceHost: "timesofindia.indiatimes.com",
    url: "https://timesofindia.indiatimes.com/rssfeeds/1081479906.cms",
    category: "BOLLYWOOD",
    maxItems: 10,
    requireCinemaKeywords: true,
    requireIndiaKeywords: true,
  },
  {
    id: "pinkvilla",
    sourceName: "Pinkvilla",
    sourceHost: "pinkvilla.com",
    url: "https://www.pinkvilla.com/rss.xml",
    category: "BOLLYWOOD",
    maxItems: 12,
    requireCinemaKeywords: true,
    requireIndiaKeywords: true,
  },
  {
    id: "koimoi",
    sourceName: "Koimoi",
    sourceHost: "koimoi.com",
    url: "https://www.koimoi.com/feed/",
    category: "BOLLYWOOD",
    maxItems: 12,
    requireCinemaKeywords: true,
    requireIndiaKeywords: true,
  },
  {
    id: "filmfare",
    sourceName: "Filmfare",
    sourceHost: "filmfare.com",
    url: "https://www.filmfare.com/feeds/feeds-news.xml",
    category: "BOLLYWOOD",
    maxItems: 10,
    requireCinemaKeywords: true,
  },

  // 4. Asian (East & Southeast Asian Cinema/TV — strictly excluding India)
  {
    id: "soompi",
    sourceName: "Soompi",
    sourceHost: "soompi.com",
    url: "https://www.soompi.com/feed",
    category: "ASIAN",
    maxItems: 12,
    requireCinemaKeywords: true,
    excludeIndia: true,
  },
  {
    id: "zapzee",
    sourceName: "Zapzee",
    sourceHost: "zapzee.net",
    url: "https://zapzee.net/feed/",
    category: "ASIAN",
    maxItems: 10,
    requireCinemaKeywords: true,
    excludeIndia: true,
  },
  {
    id: "dramabeans",
    sourceName: "Dramabeans",
    sourceHost: "dramabeans.com",
    url: "https://www.dramabeans.com/feed/",
    category: "ASIAN",
    maxItems: 8,
    excludeIndia: true,
  },
  {
    id: "ann",
    sourceName: "Anime News Network",
    sourceHost: "animenewsnetwork.com",
    url: "https://www.animenewsnetwork.com/all/rss.xml?ann-edition=us",
    category: "ASIAN",
    maxItems: 12,
    excludeIndia: true,
  },
  {
    id: "myanimelist",
    sourceName: "MyAnimeList",
    sourceHost: "myanimelist.net",
    url: "https://myanimelist.net/rss/news.xml",
    category: "ASIAN",
    maxItems: 10,
    excludeIndia: true,
  },
  {
    id: "scmp-culture",
    sourceName: "SCMP",
    sourceHost: "scmp.com",
    url: "https://www.scmp.com/rss/322262/feed",
    category: "ASIAN",
    maxItems: 12,
    requireCinemaKeywords: true,
    excludeIndia: true,
  },
  {
    id: "easternkicks",
    sourceName: "EasternKicks",
    sourceHost: "easternkicks.com",
    url: "https://www.easternkicks.com/feed/",
    category: "ASIAN",
    maxItems: 10,
    excludeIndia: true,
  },
  {
    id: "cinema-escapist",
    sourceName: "Cinema Escapist",
    sourceHost: "cinemaescapist.com",
    url: "https://www.cinemaescapist.com/feed/",
    category: "ASIAN",
    maxItems: 8,
    excludeIndia: true,
  },

  // 5. World Wide (UK, Europe, Australia, Latin America & International Festivals)
  {
    id: "guardian-film",
    sourceName: "The Guardian",
    sourceHost: "theguardian.com",
    url: "https://www.theguardian.com/film/rss",
    category: "WORLDWIDE",
    maxItems: 14,
  },
  {
    id: "bbc-entertainment",
    sourceName: "BBC",
    sourceHost: "bbc.co.uk",
    url: "https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml",
    category: "WORLDWIDE",
    maxItems: 10,
    requireCinemaKeywords: true,
  },
  {
    id: "variety-global",
    sourceName: "Variety Global",
    sourceHost: "variety.com",
    url: "https://variety.com/v/global/feed/",
    category: "WORLDWIDE",
    maxItems: 10,
  },
  {
    id: "nme-film",
    sourceName: "NME",
    sourceHost: "nme.com",
    url: "https://www.nme.com/news/film/feed",
    category: "WORLDWIDE",
    maxItems: 10,
  },
  {
    id: "digital-spy-movies",
    sourceName: "Digital Spy",
    sourceHost: "digitalspy.com",
    url: "https://www.digitalspy.com/rss/movies.xml",
    category: "WORLDWIDE",
    maxItems: 10,
  },
  {
    id: "film-stories-uk",
    sourceName: "Film Stories",
    sourceHost: "filmstories.co.uk",
    url: "https://filmstories.co.uk/feed/",
    category: "WORLDWIDE",
    maxItems: 10,
  },
  {
    id: "screenhub-au",
    sourceName: "ScreenHub",
    sourceHost: "screenhub.com.au",
    url: "https://www.screenhub.com.au/feed/",
    category: "WORLDWIDE",
    maxItems: 10,
    requireCinemaKeywords: true,
  },
  {
    id: "mubi-notebook",
    sourceName: "MUBI Notebook",
    sourceHost: "mubi.com",
    url: "https://mubi.com/notebook/posts.rss",
    category: "WORLDWIDE",
    maxItems: 10,
  },
  {
    id: "the-film-stage",
    sourceName: "The Film Stage",
    sourceHost: "thefilmstage.com",
    url: "https://thefilmstage.com/feed/",
    category: "WORLDWIDE",
    maxItems: 10,
  },

  // 6. Partner Outlets — DYNAMICALLY GATED against live Approved Critics in Postgres!
  // Only outlets whose domain belongs to an Approved Critic or linked Publication are synced & shown.
  {
    id: "cosmic-circus",
    sourceName: "The Cosmic Circus",
    sourceHost: "thecosmiccircus.com",
    url: "https://thecosmiccircus.com/feed/",
    category: "PARTNER_OUTLETS",
    maxItems: 12,
  },
  {
    id: "film-obsessive",
    sourceName: "Film Obsessive",
    sourceHost: "filmobsessive.com",
    url: "https://filmobsessive.com/feed/",
    category: "PARTNER_OUTLETS",
    maxItems: 12,
  },
  {
    id: "brent-marchant",
    sourceName: "Brent Marchant",
    sourceHost: "brentmarchant.com",
    url: "https://brentmarchant.com/feed/",
    category: "PARTNER_OUTLETS",
    maxItems: 12,
  },
  {
    id: "movies-with-tarek",
    sourceName: "Movies With Tarek",
    sourceHost: "movieswithtarek.com",
    url: "https://movieswithtarek.com/feed/",
    category: "PARTNER_OUTLETS",
    maxItems: 12,
  },
  {
    id: "loud-and-clear",
    sourceName: "Loud and Clear Reviews",
    sourceHost: "loudandclearreviews.com",
    url: "https://loudandclearreviews.com/feed/",
    category: "PARTNER_OUTLETS",
    maxItems: 12,
  },
  {
    id: "asian-movie-pulse",
    sourceName: "Asian Movie Pulse",
    sourceHost: "asianmoviepulse.com",
    url: "https://asianmoviepulse.com/feed/",
    category: "PARTNER_OUTLETS",
    maxItems: 12,
  },
];

export interface MatchedTitleInfo {
  id: string;
  slug: string;
  title: string;
  type: "MOVIE" | "TV_SERIES";
  releaseYear: number;
  posterUrl: string;
  backdropUrl: string | null;
  genres: string[];
  isUpcoming: boolean;
  hasFoundersCut: boolean;
  foundersCutScore: number;
  criticScore: number | null;
  criticReviewCount: number;
  roomScore: number | null;
  roomReviewCount: number;
  roomVerdictBadgeClass: string | null;
  verdictLabel: string;
  verdictBgClass: string;
}

export interface PublicNewsItem {
  id: string;
  url: string;
  outboundUrl: string;
  headline: string;
  teaser: string | null;
  sourceName: string;
  sourceHost: string;
  category: ConcreteNewsCategory;
  topicTag: NewsTopicTag | null;
  publishedAt: string;
  matchedTitle: MatchedTitleInfo | null;
}

export interface NewsSpotlightCluster {
  title: MatchedTitleInfo;
  leadStory: PublicNewsItem;
  relatedStories: PublicNewsItem[];
  totalStories: number;
}

export interface NewsSectionBriefing {
  category: ConcreteNewsCategory;
  label: string;
  totalCount: number;
  stories: PublicNewsItem[];
}

export interface PaginatedNewsResult {
  items: PublicNewsItem[];
  spotlightClusters: NewsSpotlightCluster[];
  partnerDispatches: PublicNewsItem[];
  sectionBriefings: NewsSectionBriefing[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
  categoryCounts: Record<NewsCategoryKey, number>;
  lastSyncedAt: string | null;
}

const CINEMA_TV_KEYWORD_RE =
  /\b(film|movie|cinema|drama|series|season|episode|trailer|teaser|poster|cast|casting|actor|actress|director|box office|netflix|disney\+|apple tv|prime video|hbo|streaming|theaters|theatrical|premiere|festival|anime|k-drama|kdrama)\b/i;

const INDIA_CINEMA_RE =
  /\b(bollywood|tollywood|kollywood|mollywood|sandalwood|hindi film|indian film|indian cinema|mumbai|telugu|tamil|malayalam|kannada|marathi|pan-india|shah rukh|srk|salman khan|aamir khan|akshay kumar|ranbir kapoor|ranveer singh|deepika padukone|alia bhatt|hrithik|prabhas|allu arjun|rajinikanth|kamal haasan|vijay|ajith|suriya|dhanush|vikram|mahesh babu|ntr|ram charan|yash|rishab shetty|mammootty|mohanlal|ss rajamouli|bhansali|rohit shetty|karan johar|yash raj|yrf|dharma|maddock|jiocinema|hotstar|zee5|sonyliv|crore|rs\.?\s*\d+)\b/i;

const TABLOID_GOSSIP_RE =
  /\b(paparazzi|funeral|airport look|gym look|spotted at|dating rumors?|breakup|divorce|wedding pics?|baby bump|pregnancy|net worth|plastic surgery|trolled for|slams trolls|recalls living in|birthday wishes|bikini|vacation pics?|hospitali[sz]ed|insta official|makes relationship|gets engaged|engaged to boyfriend|engaged to girlfriend|paps?)\b/i;

const RETROSPECTIVE_SIGNAL_RE =
  /\b(anniversary|retrospective|revisit(?:s|ing)?|turns\s+\d+|at\s+\d+|classic|restoration|4k|criterion|blu-ray|archive|throwback|legacy of)\b/i;

const ROUNDUP_HEADLINE_RE =
  /\b(most anticipated|best movies|best films|top \d+|new to streaming|coming to netflix|coming to prime|what to watch|weekend read|movies of 20\d\d|films of 20\d\d)\b/i;

const STRONG_PRODUCTION_RE =
  /\b(box office|trailer|teaser|review|release date|premiere|in theaters|streaming|netflix|prime video|disney\+|hbo|apple tv|season \d|oscars?|golden globes?|bafta|cannes|sundance|sequel|remake|biopic|soundtrack|casting|directed by|filmmaker|showrunner)\b/i;

function isTabloidGossip(headline: string, teaser: string | null): boolean {
  const combined = `${headline} ${teaser ?? ""}`;
  if (!TABLOID_GOSSIP_RE.test(combined)) return false;
  return !STRONG_PRODUCTION_RE.test(headline);
}

export function detectNewsTopicTag(headline: string): NewsTopicTag | null {
  if (/\b(trailer|teaser|first look|sneak peek|official clip)\b/i.test(headline)) {
    return "Trailer";
  }
  if (
    /\b(box office|grosses?|opening weekend|\$\d+(?:\.\d+)?\s*(?:m|million|b|billion)|crore)\b/i.test(
      headline
    )
  ) {
    return "Box Office";
  }
  if (/\breview\b/i.test(headline)) {
    return "Review";
  }
  if (
    /\b(oscars?|academy awards?|golden globes?|bafta|emmys?|cannes|venice|sundance|tiff|berlinale|awards?)\b/i.test(
      headline
    )
  ) {
    return "Awards";
  }
  if (/\b(renewed|season \d+ ordered|cancel(?:ed|led)|greenlit|greenlights?)\b/i.test(headline)) {
    return "Renewal";
  }
  if (/\b(cast(?:s|ing)?|joins? cast|to star|attached to star|boards?)\b/i.test(headline)) {
    return "Casting";
  }
  if (/\b(scoop|exclusive)\b/i.test(headline)) {
    return "Scoop";
  }
  return null;
}

function normalizeHost(rawUrl: string): string | null {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Returns the exact set of website hostnames belonging to currently Approved Critics
 * and their linked Publication Hubs in Postgres. Used to dynamically gate Partner Outlets.
 */
async function getApprovedCriticHosts(): Promise<Set<string>> {
  const hosts = new Set<string>();

  const approvedCritics = await prisma.user.findMany({
    where: { isCritic: true },
    select: {
      criticProfileLinks: true,
      publication: {
        select: { websiteUrl: true },
      },
      criticApplications: {
        where: { status: "APPROVED" },
        select: { portfolioLinks: true },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  for (const critic of approvedCritics) {
    const rawSources = [
      critic.criticProfileLinks,
      critic.publication?.websiteUrl,
      critic.criticApplications[0]?.portfolioLinks,
    ];
    for (const raw of rawSources) {
      for (const url of extractPublicCriticUrls(raw, 10)) {
        const host = normalizeHost(url);
        if (host) hosts.add(host);
      }
    }
  }

  return hosts;
}

function decodeEntitiesAndStripHtml(raw: string): string {
  if (!raw) return "";
  let text = raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ");

  text = text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&hellip;/g, "…")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/&lsquo;/g, "‘")
    .replace(/&rsquo;/g, "’")
    .replace(/&ldquo;/g, "“")
    .replace(/&rdquo;/g, "”")
    // Strip any double-encoded HTML tags (e.g. &lt;i&gt;...&lt;/i&gt;) after entity decoding
    .replace(/<[^>]+>/g, " ")
    .replace(/\bThe post\b[\s\S]*?\bappeared first on\b[\s\S]*$/i, "")
    .replace(/\[\s*…\s*\]|\[\s*\.\.\.\s*\]/g, "…")
    .replace(/\s+/g, " ")
    .trim();

  return text;
}

function buildShortTeaser(rawDescription: string, headline: string): string | null {
  const cleaned = decodeEntitiesAndStripHtml(rawDescription);
  if (!cleaned || cleaned.length < 24) return null;

  const normHead = headline.toLowerCase().replace(/[^a-z0-9]/g, "");
  const normDesc = cleaned.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (normHead && normDesc.startsWith(normHead) && normDesc.length <= normHead.length + 12) {
    return null;
  }

  // Strict Google News–style brief factual teaser cap (never a substitute for the full article)
  const MAX_LEN = 140;
  if (cleaned.length <= MAX_LEN) return cleaned;

  const sliced = cleaned.slice(0, MAX_LEN);
  const lastSpace = sliced.lastIndexOf(" ");
  const cut = lastSpace > 80 ? sliced.slice(0, lastSpace) : sliced;
  return `${cut.replace(/[,;:\-–—\s]+$/, "")}…`;
}

function normalizeArticleUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const dropPrefixes = ["utm_", "fbclid", "gclid", "mc_", "ref"];
    for (const key of Array.from(parsed.searchParams.keys())) {
      const lower = key.toLowerCase();
      if (dropPrefixes.some((p) => lower === p || lower.startsWith(p))) {
        parsed.searchParams.delete(key);
      }
    }
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return null;
  }
}

function extractXmlTag(block: string, tag: string): string {
  const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return match ? match[1] : "";
}

interface ParsedFeedEntry {
  headline: string;
  url: string;
  teaser: string | null;
  publishedAt: Date;
}

function parseRssOrAtomEntries(xml: string, maxItems: number): ParsedFeedEntry[] {
  const entries: ParsedFeedEntry[] = [];
  const now = Date.now();
  const maxFutureMs = now + 24 * 60 * 60 * 1000;
  const maxPastMs = now - 30 * 24 * 60 * 60 * 1000;

  const rssMatches = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)];
  for (const m of rssMatches) {
    if (entries.length >= maxItems) break;
    const block = m[1];
    const headline = decodeEntitiesAndStripHtml(extractXmlTag(block, "title"));
    const rawLink = decodeEntitiesAndStripHtml(extractXmlTag(block, "link"));
    const url = normalizeArticleUrl(rawLink);
    if (!headline || !url || headline.length < 10) continue;

    const rawDate =
      extractXmlTag(block, "pubDate") ||
      extractXmlTag(block, "dc:date") ||
      extractXmlTag(block, "published");
    const parsedTime = rawDate ? Date.parse(decodeEntitiesAndStripHtml(rawDate)) : NaN;
    const publishedMs = Number.isFinite(parsedTime) ? Math.min(parsedTime, now) : now;
    if (publishedMs > maxFutureMs || publishedMs < maxPastMs) continue;

    const rawDesc =
      extractXmlTag(block, "description") || extractXmlTag(block, "summary");
    const teaser = buildShortTeaser(rawDesc, headline);

    entries.push({
      headline: headline.slice(0, 220),
      url,
      teaser,
      publishedAt: new Date(publishedMs),
    });
  }

  if (entries.length > 0) return entries;

  const atomMatches = [...xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi)];
  for (const m of atomMatches) {
    if (entries.length >= maxItems) break;
    const block = m[1];
    const headline = decodeEntitiesAndStripHtml(extractXmlTag(block, "title"));
    const linkAttr =
      block.match(/<link[^>]+rel=["']alternate["'][^>]+href=["']([^"']+)["']/i)?.[1] ||
      block.match(/<link[^>]+href=["']([^"']+)["']/i)?.[1] ||
      "";
    const url = normalizeArticleUrl(decodeEntitiesAndStripHtml(linkAttr));
    if (!headline || !url || headline.length < 10) continue;

    const rawDate =
      extractXmlTag(block, "published") || extractXmlTag(block, "updated");
    const parsedTime = rawDate ? Date.parse(decodeEntitiesAndStripHtml(rawDate)) : NaN;
    const publishedMs = Number.isFinite(parsedTime) ? Math.min(parsedTime, now) : now;
    if (publishedMs > maxFutureMs || publishedMs < maxPastMs) continue;

    const rawDesc = extractXmlTag(block, "summary") || extractXmlTag(block, "content");
    const teaser = buildShortTeaser(rawDesc, headline);

    entries.push({
      headline: headline.slice(0, 220),
      url,
      teaser,
      publishedAt: new Date(publishedMs),
    });
  }

  return entries;
}

async function fetchFeedXml(url: string, timeoutMs = 10000): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "theCineMontage-NewsBot/1.0 (+https://thecinemontage.com/news)",
        Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const text = await res.text();
    if (!text.includes("<item") && !text.includes("<entry")) return null;
    return text;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface MatchableTitle {
  id: string;
  normTitle: string;
  wordCount: number;
  releaseYear: number;
  regex: RegExp | null;
}

const GENERIC_SINGLE_WORD_STOP = new Set([
  "movie",
  "movies",
  "series",
  "season",
  "episode",
  "review",
  "trailer",
  "teaser",
  "oscars",
  "golden",
  "monster",
  "friends",
  "legacy",
  "revenge",
  "secret",
  "shadow",
  "escape",
  "family",
  "normal",
  "mother",
  "father",
  "sister",
  "brother",
  "doctor",
  "prison",
  "killer",
  "hunter",
  "dragon",
  "empire",
  "legend",
  "studio",
  "nobody",
  "return",
  "summer",
  "winter",
  "spring",
  "autumn",
  "holiday",
  "wedding",
  "forever",
  "nothing",
  "someone",
  "welcome",
  "perfect",
  "justice",
  "journey",
  "kingdom",
  "miracle",
  "promise",
  "project",
  "missing",
  "netflix",
  "american",
  "scream",
  "avatar",
]);

const GENERIC_MULTI_WORD_STOP = new Set([
  "the domestic",
  "the studio",
  "the agency",
  "the family",
  "the mother",
  "the father",
  "the return",
  "the movie",
  "the film",
  "the series",
  "the show",
  "the sequel",
  "box office",
  "new year",
  "best picture",
  "golden globe",
  "golden globes",
  "most anticipated",
]);

function normalizeTitleForMatch(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9':\-\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildTitleMatcher(
  titles: Array<{ id: string; title: string; releaseYear: number }>
) {
  const quotedMap = new Map<string, MatchableTitle>();
  const unquotedCandidates: MatchableTitle[] = [];

  const sorted = [...titles].sort((a, b) => b.releaseYear - a.releaseYear);

  for (const t of sorted) {
    const norm = normalizeTitleForMatch(t.title);
    if (!norm || norm.length < 4) continue;
    const words = norm.split(" ").filter(Boolean);
    const entry: MatchableTitle = {
      id: t.id,
      normTitle: norm,
      wordCount: words.length,
      releaseYear: t.releaseYear,
      regex: null,
    };

    if (!quotedMap.has(norm)) {
      quotedMap.set(norm, entry);
    }

    const allowUnquoted =
      (words.length >= 2 &&
        norm.length >= 8 &&
        !GENERIC_MULTI_WORD_STOP.has(norm)) ||
      (words.length === 1 &&
        norm.length >= 7 &&
        !GENERIC_SINGLE_WORD_STOP.has(norm));

    if (allowUnquoted) {
      entry.regex = new RegExp(`(?<![a-z0-9])${escapeRegExp(norm)}(?![a-z0-9])`, "i");
      unquotedCandidates.push(entry);
    }
  }

  unquotedCandidates.sort(
    (a, b) => b.normTitle.length - a.normTitle.length || b.releaseYear - a.releaseYear
  );

  const currentYear = new Date().getUTCFullYear();

  return function matchStoryToTitleId(
    headline: string,
    teaser: string | null,
    options?: { isPartnerOutlet?: boolean }
  ): string | null {
    const isPartnerOutlet = Boolean(options?.isPartnerOutlet);
    const isRoundupHeadline = ROUNDUP_HEADLINE_RE.test(headline);
    const hasRetrospectiveSignal = RETROSPECTIVE_SIGNAL_RE.test(headline);

    const candidates = new Map<
      string,
      { entry: MatchableTitle; baseScore: number }
    >();

    const recordCandidate = (entry: MatchableTitle, baseScore: number) => {
      const existing = candidates.get(entry.id);
      if (!existing || baseScore > existing.baseScore) {
        candidates.set(entry.id, { entry, baseScore });
      }
    };

    // Pass 1: Quoted titles in headline
    const quoteMatches = [
      ...headline.matchAll(/[‘“"']([^‘’“”"']{3,70})[’”"']/g),
    ];
    for (const qm of quoteMatches) {
      const candidate = normalizeTitleForMatch(qm[1]);
      if (!candidate || candidate.length < 4) continue;
      if (!candidate.includes(" ") && GENERIC_SINGLE_WORD_STOP.has(candidate)) {
        continue;
      }
      if (GENERIC_MULTI_WORD_STOP.has(candidate)) continue;
      const hit = quotedMap.get(candidate);
      if (hit) recordCandidate(hit, 30);
    }

    // Pass 2: Unquoted distinctive/multi-word titles in headline
    const normHeadline = normalizeTitleForMatch(headline);
    for (const candidate of unquotedCandidates) {
      if (candidate.regex && candidate.regex.test(normHeadline)) {
        recordCandidate(candidate, 20);
      }
    }

    // Rule 3: Skip teaser-only guessing on broad roundups (e.g. "The Most Anticipated Movies of 2027")
    if (teaser && !isRoundupHeadline) {
      const teaserQuotes = [
        ...teaser.matchAll(/[‘“"']([^‘’“”"']{4,70})[’”"']/g),
      ];
      for (const qm of teaserQuotes) {
        const candidate = normalizeTitleForMatch(qm[1]);
        if (!candidate || candidate.length < 4) continue;
        if (!candidate.includes(" ") && GENERIC_SINGLE_WORD_STOP.has(candidate)) {
          continue;
        }
        if (GENERIC_MULTI_WORD_STOP.has(candidate)) continue;
        const hit = quotedMap.get(candidate);
        if (hit) recordCandidate(hit, 26);
      }
    }

    if (candidates.size === 0) return null;

    // Extract any explicit 4-digit years mentioned in headline or teaser
    const mentionedYears = new Set<number>(
      [...`${headline} ${teaser ?? ""}`.matchAll(/\b(19\d{2}|20\d{2})\b/g)].map(
        (m) => Number(m[1])
      )
    );
    const recentMentionedYears = Array.from(mentionedYears).filter(
      (y) => y >= currentYear - 1
    );
    const minRecentYear =
      recentMentionedYears.length > 0
        ? Math.min(...recentMentionedYears)
        : null;

    // Apply Rule 1 (Strict Year-Conflict Guard) and Rule 2 (Modern News Window for general industry feeds)
    const eligibleCandidates = Array.from(candidates.values()).filter(
      ({ entry }) => {
        const exactYearMentioned = mentionedYears.has(entry.releaseYear);

        // Rule 1: If article explicitly talks about 2026/2027/2028, hard-block vintage remakes (>2 yrs older)
        if (
          minRecentYear !== null &&
          !exactYearMentioned &&
          entry.releaseYear < minRecentYear - 2
        ) {
          return false;
        }

        // Rule 2: For non-partner industry feeds, require modern news window (currentYear - 3)
        // unless headline signals a classic/retrospective or explicitly mentions the older release year
        if (
          !isPartnerOutlet &&
          !hasRetrospectiveSignal &&
          !exactYearMentioned &&
          entry.releaseYear < currentYear - 3
        ) {
          return false;
        }

        return true;
      }
    );

    if (eligibleCandidates.length === 0) return null;

    let bestId: string | null = null;
    let bestScore = -Infinity;

    for (const { entry, baseScore } of eligibleCandidates) {
      let score = baseScore + Math.min(30, entry.normTitle.length);

      // Prefer a more specific subtitle match over shorthand (e.g. "Spider-Man: Brand New Day" > "Spider-Man")
      const extendsShorter = eligibleCandidates.some(
        (other) =>
          other.entry.id !== entry.id &&
          entry.normTitle.length > other.entry.normTitle.length &&
          (entry.normTitle.startsWith(`${other.entry.normTitle}:`) ||
            entry.normTitle.startsWith(`${other.entry.normTitle} `))
      );
      if (extendsShorter) score += 25;

      // Strong breaking-news recency preference
      if (mentionedYears.has(entry.releaseYear)) {
        score += 45;
      } else if (entry.releaseYear >= currentYear - 1) {
        score += 35;
      } else if (entry.releaseYear >= currentYear - 3) {
        score += 15;
      } else if (entry.releaseYear < currentYear - 5) {
        score -= 25;
      }

      if (score > bestScore) {
        bestScore = score;
        bestId = entry.id;
      }
    }

    return bestId;
  };
}

// ---------------------------------------------------------------------------
// In-memory response cache + single-flight background refresh
// ---------------------------------------------------------------------------
interface CachedNewsResponse {
  expiresAt: number;
  data: PaginatedNewsResult;
}

const NEWS_CACHE_TTL_MS = 5 * 60 * 1000;
const STALE_SYNC_THRESHOLD_MS = 45 * 60 * 1000;

const globalForNews = globalThis as unknown as {
  __tcmNewsCache?: Map<string, CachedNewsResponse>;
  __tcmNewsSyncPromise?: Promise<NewsSyncSummary> | null;
  __tcmNewsLastCheckedAt?: number;
};

function getNewsCacheMap(): Map<string, CachedNewsResponse> {
  if (!globalForNews.__tcmNewsCache) {
    globalForNews.__tcmNewsCache = new Map();
  }
  return globalForNews.__tcmNewsCache;
}

export function invalidateNewsCache() {
  globalForNews.__tcmNewsCache?.clear();
}

export interface NewsSyncSummary {
  feedsAttempted: number;
  feedsSucceeded: number;
  feedsFailed: string[];
  approvedPartnerHosts: string[];
  upsertedCount: number;
  matchedCatalogCount: number;
  prunedCount: number;
  durationMs: number;
}

export async function syncNewsFeeds(): Promise<NewsSyncSummary> {
  if (globalForNews.__tcmNewsSyncPromise) {
    return globalForNews.__tcmNewsSyncPromise;
  }

  const run = (async (): Promise<NewsSyncSummary> => {
    const startedAt = Date.now();

    const [catalogTitles, approvedCriticHosts] = await Promise.all([
      prisma.title.findMany({
        select: { id: true, title: true, releaseYear: true },
        orderBy: [{ releaseYear: "desc" }, { createdAt: "desc" }],
      }),
      getApprovedCriticHosts(),
    ]);
    const matchHeadline = buildTitleMatcher(catalogTitles);

    // Dynamically gate PARTNER_OUTLETS strictly to currently Approved Critics in Postgres
    const activeFeeds = NEWS_RSS_FEEDS.filter((feed) => {
      if (feed.category !== "PARTNER_OUTLETS") return true;
      return approvedCriticHosts.has(feed.sourceHost.toLowerCase());
    });

    const feedResults = await Promise.all(
      activeFeeds.map(async (feed) => {
        const xml = await fetchFeedXml(feed.url, 10000);
        if (!xml) return { feed, entries: [] as ParsedFeedEntry[], ok: false };
        let entries = parseRssOrAtomEntries(xml, feed.maxItems);
        if (feed.requireCinemaKeywords) {
          entries = entries.filter(
            (e) =>
              CINEMA_TV_KEYWORD_RE.test(e.headline) ||
              (e.teaser ? CINEMA_TV_KEYWORD_RE.test(e.teaser) : false)
          );
        }
        if (feed.requireIndiaKeywords) {
          entries = entries.filter((e) =>
            INDIA_CINEMA_RE.test(`${e.headline} ${e.teaser ?? ""}`)
          );
        }
        if (feed.excludeIndia) {
          entries = entries.filter(
            (e) => !INDIA_CINEMA_RE.test(`${e.headline} ${e.teaser ?? ""}`)
          );
        }
        return { feed, entries, ok: entries.length > 0 };
      })
    );

    const feedsFailed: string[] = [];
    let feedsSucceeded = 0;

    const deduped = new Map<
      string,
      {
        url: string;
        headline: string;
        teaser: string | null;
        sourceName: string;
        sourceHost: string;
        category: ConcreteNewsCategory;
        publishedAt: Date;
        matchedTitleId: string | null;
      }
    >();

    for (const res of feedResults) {
      if (res.ok) {
        feedsSucceeded += 1;
      } else {
        feedsFailed.push(res.feed.id);
      }

      for (const entry of res.entries) {
        if (deduped.has(entry.url)) continue;
        if (
          res.feed.category !== "PARTNER_OUTLETS" &&
          isTabloidGossip(entry.headline, entry.teaser)
        ) {
          continue;
        }
        const matchedTitleId = matchHeadline(entry.headline, entry.teaser, {
          isPartnerOutlet: res.feed.category === "PARTNER_OUTLETS",
        });
        deduped.set(entry.url, {
          url: entry.url,
          headline: entry.headline,
          teaser: entry.teaser,
          sourceName: res.feed.sourceName,
          sourceHost: res.feed.sourceHost,
          category: res.feed.category,
          publishedAt: entry.publishedAt,
          matchedTitleId,
        });
      }
    }

    let upsertedCount = 0;
    let matchedCatalogCount = 0;
    const rows = Array.from(deduped.values());

    const CHUNK = 20;
    for (let i = 0; i < rows.length; i += CHUNK) {
      const slice = rows.slice(i, i + CHUNK);
      await Promise.all(
        slice.map(async (row) => {
          if (row.matchedTitleId) matchedCatalogCount += 1;
          await prisma.newsItem.upsert({
            where: { url: row.url },
            update: {
              headline: row.headline,
              teaser: row.teaser,
              category: row.category,
              sourceName: row.sourceName,
              sourceHost: row.sourceHost,
              matchedTitleId: row.matchedTitleId,
            },
            create: row,
          });
          upsertedCount += 1;
        })
      );
    }

    // Re-evaluate existing non-pruned NewsItems against current catalog & matching rules
    // (automatically fixes stale matches and links newly imported 2027 titles!)
    const existingMatched = await prisma.newsItem.findMany({
      where: { matchedTitleId: { not: null } },
      select: {
        id: true,
        headline: true,
        teaser: true,
        category: true,
        matchedTitleId: true,
      },
    });
    const rematches = existingMatched
      .map((item) => ({
        id: item.id,
        oldId: item.matchedTitleId,
        newId: matchHeadline(item.headline, item.teaser, {
          isPartnerOutlet: item.category === "PARTNER_OUTLETS",
        }),
      }))
      .filter((r) => r.newId !== r.oldId);
    if (rematches.length > 0) {
      await Promise.all(
        rematches.map((r) =>
          prisma.newsItem.update({
            where: { id: r.id },
            data: { matchedTitleId: r.newId },
          })
        )
      );
    }

    // Prune:
    // 1) Older than 30 days
    // 2) Legacy category names (e.g. old ASIAN_WORLD)
    // 3) Any PARTNER_OUTLETS rows whose host is NOT currently in approvedCriticHosts
    // 4) Tabloid fluff
    // 5) Overflow beyond 600 newest rows
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const validConcreteCategories: ConcreteNewsCategory[] = [
      "TV_STREAMING",
      "HOLLYWOOD",
      "BOLLYWOOD",
      "ASIAN",
      "WORLDWIDE",
      "PARTNER_OUTLETS",
    ];
    const approvedHostList = Array.from(approvedCriticHosts);

    const [oldDeleted, legacyCatDeleted, unapprovedPartnerDeleted] =
      await Promise.all([
        prisma.newsItem.deleteMany({ where: { publishedAt: { lt: cutoff } } }),
        prisma.newsItem.deleteMany({
          where: { category: { notIn: validConcreteCategories } },
        }),
        prisma.newsItem.deleteMany({
          where: {
            category: "PARTNER_OUTLETS",
            ...(approvedHostList.length > 0
              ? { sourceHost: { notIn: approvedHostList } }
              : {}),
          },
        }),
      ]);

    const existingNonPartner = await prisma.newsItem.findMany({
      where: { category: { not: "PARTNER_OUTLETS" } },
      select: { id: true, headline: true, teaser: true },
    });
    const gossipIds = existingNonPartner
      .filter((row) => isTabloidGossip(row.headline, row.teaser))
      .map((row) => row.id);
    let gossipDeleted = 0;
    if (gossipIds.length > 0) {
      const del = await prisma.newsItem.deleteMany({
        where: { id: { in: gossipIds } },
      });
      gossipDeleted = del.count;
    }

    let overflowDeleted = 0;
    const overflowItems = await prisma.newsItem.findMany({
      select: { id: true },
      orderBy: { publishedAt: "desc" },
      skip: 900,
    });
    if (overflowItems.length > 0) {
      const del = await prisma.newsItem.deleteMany({
        where: { id: { in: overflowItems.map((x) => x.id) } },
      });
      overflowDeleted = del.count;
    }

    invalidateNewsCache();
    globalForNews.__tcmNewsLastCheckedAt = Date.now();

    return {
      feedsAttempted: activeFeeds.length,
      feedsSucceeded,
      feedsFailed,
      approvedPartnerHosts: approvedHostList,
      upsertedCount,
      matchedCatalogCount,
      prunedCount:
        oldDeleted.count +
        legacyCatDeleted.count +
        unapprovedPartnerDeleted.count +
        gossipDeleted +
        overflowDeleted,
      durationMs: Date.now() - startedAt,
    };
  })().finally(() => {
    globalForNews.__tcmNewsSyncPromise = null;
  });

  globalForNews.__tcmNewsSyncPromise = run;
  return run;
}

const BRIEFING_SECTIONS: Array<{
  category: ConcreteNewsCategory;
  label: string;
}> = [
  { category: "TV_STREAMING", label: "TV & Streaming" },
  { category: "HOLLYWOOD", label: "Hollywood" },
  { category: "BOLLYWOOD", label: "Bollywood" },
  { category: "ASIAN", label: "Asian" },
  { category: "WORLDWIDE", label: "World Wide" },
];

export async function getPaginatedNews(options?: {
  category?: string | null;
  q?: string | null;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedNewsResult> {
  const rawCategory = (options?.category || "ALL").toUpperCase() as NewsCategoryKey;
  const category: NewsCategoryKey = VALID_NEWS_CATEGORIES.has(rawCategory)
    ? rawCategory
    : "ALL";
  const q = (options?.q || "").trim();
  const page = Math.max(1, Math.min(50, Math.floor(options?.page || 1)));
  const pageSize = Math.max(6, Math.min(48, Math.floor(options?.pageSize || 28)));

  const cacheKey = `${category}|${q.toLowerCase()}|${page}|${pageSize}`;
  const cache = getNewsCacheMap();
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const latestItem = await prisma.newsItem.findFirst({
    select: { createdAt: true },
    orderBy: { createdAt: "desc" },
  });

  if (!latestItem) {
    try {
      await syncNewsFeeds();
    } catch {
      // Serve gracefully if offline
    }
  } else {
    const lastCheck = globalForNews.__tcmNewsLastCheckedAt ?? latestItem.createdAt.getTime();
    if (Date.now() - lastCheck > STALE_SYNC_THRESHOLD_MS && !globalForNews.__tcmNewsSyncPromise) {
      globalForNews.__tcmNewsLastCheckedAt = Date.now();
      syncNewsFeeds().catch(() => {});
    }
  }

  // Always enforce live Approved Critic gating at query time too (belt-and-suspenders)
  const approvedCriticHosts = await getApprovedCriticHosts();
  const approvedHostList = Array.from(approvedCriticHosts);

  const partnerGateCondition: Record<string, unknown> =
    approvedHostList.length > 0
      ? {
          OR: [
            { category: { not: "PARTNER_OUTLETS" } },
            {
              category: "PARTNER_OUTLETS",
              sourceHost: { in: approvedHostList },
            },
          ],
        }
      : { category: { not: "PARTNER_OUTLETS" } };

  const andClauses: Array<Record<string, unknown>> = [partnerGateCondition];

  if (category !== "ALL") {
    andClauses.push({ category });
  }

  if (q) {
    andClauses.push({
      OR: [
        { headline: { contains: q, mode: "insensitive" } },
        { teaser: { contains: q, mode: "insensitive" } },
        { sourceName: { contains: q, mode: "insensitive" } },
        { matchedTitle: { title: { contains: q, mode: "insensitive" } } },
      ],
    });
  }

  const where = { AND: andClauses };

  const titleInclude = {
    matchedTitle: {
      select: {
        id: true,
        slug: true,
        title: true,
        type: true,
        releaseYear: true,
        posterUrl: true,
        backdropUrl: true,
        genres: true,
        isUpcoming: true,
        hasFoundersCut: true,
        foundersCutScore: true,
        criticScore: true,
        criticReviewCount: true,
        roomScore: true,
        roomReviewCount: true,
        inTheaters: true,
        releaseDate: true,
        digitalReleaseDate: true,
        watchProviders: true,
        budget: true,
        revenue: true,
      },
    },
  } as const;

  const includeEditorialSections = page === 1 && !q;
  const includeFrontPageBriefings = includeEditorialSections && category === "ALL";

  const [
    rows,
    total,
    groupedCounts,
    refreshedLatest,
    matchedRows,
    partnerRows,
    briefingRowsPerSection,
  ] = await Promise.all([
    prisma.newsItem.findMany({
      where,
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: titleInclude,
    }),
    prisma.newsItem.count({ where }),
    prisma.newsItem.groupBy({
      by: ["category"],
      where: partnerGateCondition,
      _count: { _all: true },
    }),
    prisma.newsItem.findFirst({
      select: { createdAt: true },
      orderBy: { createdAt: "desc" },
    }),
    includeEditorialSections
      ? prisma.newsItem.findMany({
          where: {
            AND: [...andClauses, { matchedTitleId: { not: null } }],
          },
          orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
          take: 80,
          include: titleInclude,
        })
      : Promise.resolve([]),
    includeFrontPageBriefings && approvedHostList.length > 0
      ? prisma.newsItem.findMany({
          where: {
            category: "PARTNER_OUTLETS",
            sourceHost: { in: approvedHostList },
          },
          orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
          take: 8,
          include: titleInclude,
        })
      : Promise.resolve([]),
    includeFrontPageBriefings
      ? Promise.all(
          BRIEFING_SECTIONS.map((sec) =>
            prisma.newsItem.findMany({
              where: { category: sec.category },
              orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
              take: 3,
              include: titleInclude,
            })
          )
        )
      : Promise.resolve([]),
  ]);

  const categoryCounts: Record<NewsCategoryKey, number> = {
    ALL: 0,
    TV_STREAMING: 0,
    HOLLYWOOD: 0,
    BOLLYWOOD: 0,
    ASIAN: 0,
    WORLDWIDE: 0,
    PARTNER_OUTLETS: 0,
  };

  for (const g of groupedCounts) {
    const key = g.category as ConcreteNewsCategory;
    if (key in categoryCounts) {
      categoryCounts[key] = g._count._all;
      categoryCounts.ALL += g._count._all;
    }
  }

  const mapRow = (row: (typeof rows)[number]): PublicNewsItem => {
    let matchedTitle: MatchedTitleInfo | null = null;
    if (row.matchedTitle) {
      const mt = row.matchedTitle;
      const effectiveScore =
        mt.hasFoundersCut !== false
          ? mt.foundersCutScore
          : mt.criticScore ?? mt.foundersCutScore;
      const isClassic = shouldUseHomeMovieVerdict({
        type: mt.type as "MOVIE" | "TV_SERIES",
        releaseYear: mt.releaseYear,
        releaseDate: mt.releaseDate,
        inTheaters: mt.inTheaters,
        isUpcoming: mt.isUpcoming,
        watchProviders: Array.isArray(mt.watchProviders)
          ? (mt.watchProviders as Array<{ type?: string }>)
          : null,
        digitalReleaseDate: mt.digitalReleaseDate,
        budget: mt.budget,
        revenue: mt.revenue,
      });
      const verdict = getVerdict(
        effectiveScore,
        mt.type as "MOVIE" | "TV_SERIES",
        { isClassic }
      );
      const roomVerdict =
        mt.roomScore !== null
          ? getVerdict(mt.roomScore, mt.type as "MOVIE" | "TV_SERIES", {
              isClassic,
            })
          : null;
      matchedTitle = {
        id: mt.id,
        slug: mt.slug,
        title: mt.title,
        type: mt.type as "MOVIE" | "TV_SERIES",
        releaseYear: mt.releaseYear,
        posterUrl: mt.posterUrl,
        backdropUrl: mt.backdropUrl,
        genres: mt.genres ?? [],
        isUpcoming: mt.isUpcoming,
        hasFoundersCut: mt.hasFoundersCut,
        foundersCutScore: mt.foundersCutScore,
        criticScore: mt.criticScore,
        criticReviewCount: mt.criticReviewCount,
        roomScore: mt.roomScore,
        roomReviewCount: mt.roomReviewCount,
        roomVerdictBadgeClass: roomVerdict ? roomVerdict.badgeClass : null,
        verdictLabel: verdict.shortTag,
        verdictBgClass: verdict.scoreBgClass,
      };
    }

    return {
      id: row.id,
      url: row.url,
      outboundUrl: withCriticReferralUtm(row.url),
      headline: row.headline,
      teaser: row.teaser,
      sourceName: row.sourceName,
      sourceHost: row.sourceHost,
      category: row.category as ConcreteNewsCategory,
      topicTag: detectNewsTopicTag(row.headline),
      publishedAt: row.publishedAt.toISOString(),
      matchedTitle,
    };
  };

  const items: PublicNewsItem[] = rows.map(mapRow);
  const partnerDispatches: PublicNewsItem[] = partnerRows.map(mapRow);

  const sectionBriefings: NewsSectionBriefing[] = includeFrontPageBriefings
    ? BRIEFING_SECTIONS.map((sec, idx) => ({
        category: sec.category,
        label: sec.label,
        totalCount: categoryCounts[sec.category] ?? 0,
        stories: (briefingRowsPerSection[idx] ?? []).map(mapRow),
      })).filter((b) => b.stories.length > 0)
    : [];

  const clusterMap = new Map<
    string,
    { title: MatchedTitleInfo; stories: PublicNewsItem[] }
  >();
  for (const rawRow of matchedRows) {
    const mapped = mapRow(rawRow);
    if (!mapped.matchedTitle) continue;
    const key = mapped.matchedTitle.id;
    const existing = clusterMap.get(key);
    if (existing) {
      existing.stories.push(mapped);
    } else {
      clusterMap.set(key, { title: mapped.matchedTitle, stories: [mapped] });
    }
  }

  const spotlightClusters: NewsSpotlightCluster[] = Array.from(
    clusterMap.values()
  )
    .sort((a, b) => {
      const aMulti = a.stories.length >= 2 ? 1 : 0;
      const bMulti = b.stories.length >= 2 ? 1 : 0;
      if (bMulti !== aMulti) return bMulti - aMulti;
      if (b.stories.length !== a.stories.length) {
        return b.stories.length - a.stories.length;
      }
      const aBackdrop = a.title.backdropUrl ? 1 : 0;
      const bBackdrop = b.title.backdropUrl ? 1 : 0;
      if (bBackdrop !== aBackdrop) return bBackdrop - aBackdrop;
      return (
        Date.parse(b.stories[0].publishedAt) -
        Date.parse(a.stories[0].publishedAt)
      );
    })
    .slice(0, 6)
    .map((cluster) => {
      const [leadStory, ...rest] = cluster.stories;
      const distinctOutlets: PublicNewsItem[] = [];
      const sameOutlets: PublicNewsItem[] = [];
      const seenSources = new Set<string>([leadStory.sourceName]);
      for (const s of rest) {
        if (!seenSources.has(s.sourceName)) {
          seenSources.add(s.sourceName);
          distinctOutlets.push(s);
        } else {
          sameOutlets.push(s);
        }
      }
      const relatedStories = [...distinctOutlets, ...sameOutlets].slice(0, 3);
      return {
        title: cluster.title,
        leadStory,
        relatedStories,
        totalStories: cluster.stories.length,
      };
    });

  const data: PaginatedNewsResult = {
    items,
    spotlightClusters,
    partnerDispatches,
    sectionBriefings,
    total,
    page,
    pageSize,
    hasMore: page * pageSize < total,
    categoryCounts,
    lastSyncedAt: refreshedLatest ? refreshedLatest.createdAt.toISOString() : null,
  };

  cache.set(cacheKey, { expiresAt: Date.now() + NEWS_CACHE_TTL_MS, data });
  return data;
}
