export function extractSafeUrls(
  raw: string | null | undefined,
  maxUrls = 3
): string[] {
  if (!raw) return [];

  const tokens = raw
    .split(/[\s,;<>()"']+/)
    .map((t) => t.replace(/[.,;!?)]+$/, "").trim())
    .filter(Boolean);

  const unique = new Set<string>();

  for (const token of tokens) {
    let candidate = token;

    if (!/^https?:\/\//i.test(candidate)) {
      // Ignore email addresses (e.g. name@domain.com) while allowing paths like youtube.com/@channel
      const hostPart = candidate.split("/")[0] ?? "";
      if (hostPart.includes("@")) continue;
      // Match bare domains like Thecosmiccircus.com, www.example.co.uk/reviews, youtube.com/@name
      if (!/^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/.*)?$/i.test(candidate)) {
        continue;
      }
      candidate = `https://${candidate}`;
    }

    try {
      const parsed = new URL(candidate);
      if (
        (parsed.protocol === "https:" || parsed.protocol === "http:") &&
        parsed.hostname.includes(".")
      ) {
        unique.add(parsed.toString());
      }
    } catch {
      // ignore invalid URLs
    }
  }

  return Array.from(unique).slice(0, maxUrls);
}

export const COMPETITOR_AGGREGATOR_HOSTS = [
  "rottentomatoes.com",
  "imdb.com",
  "letterboxd.com",
  "boxd.it",
  "metacritic.com",
  "themoviedb.org",
  "trakt.tv",
  "fandango.com",
];

export function isCompetitorAggregatorUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^www\./i, "").toLowerCase();
    return COMPETITOR_AGGREGATOR_HOSTS.some(
      (blocked) => host === blocked || host.endsWith(`.${blocked}`)
    );
  } catch {
    return false;
  }
}

export function extractPublicCriticUrls(
  raw: string | null | undefined,
  maxUrls = 6
): string[] {
  return extractSafeUrls(raw, 20)
    .filter((url) => !isCompetitorAggregatorUrl(url))
    .slice(0, maxUrls);
}

export function resolvePublicCriticLinks(
  approvedOverride: string | null | undefined,
  fallbackApplicationLinks: string | null | undefined,
  maxUrls = 6
): Array<{ url: string; label: string }> {
  const source =
    approvedOverride !== null && approvedOverride !== undefined
      ? approvedOverride
      : fallbackApplicationLinks;
  return extractPublicCriticUrls(source, maxUrls).map((url) => ({
    url,
    label: formatCriticLinkLabel(url),
  }));
}

export function formatCriticLinkLabel(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    if (host.includes("youtube.com") || host.includes("youtu.be")) return "YouTube";
    if (host.includes("rottentomatoes.com")) return "Rotten Tomatoes";
    if (host.includes("letterboxd.com")) return "Letterboxd";
    if (host.includes("substack.com")) return "Substack";
    if (host.includes("linktr.ee")) return "Linktree";
    if (host.includes("imdb.com")) return "IMDb";
    if (host.includes("themoviedb.org")) return "TMDB";
    if (host.includes("instagram.com")) return "Instagram";
    if (host.includes("threads.net") || host.includes("threads.com")) return "Threads";
    if (host.includes("bsky.app")) return "Bluesky";
    if (host.includes("tiktok.com")) return "TikTok";
    if (host.includes("facebook.com")) return "Facebook";
    if (host.includes("x.com") || host.includes("twitter.com")) return "X";
    if (host.includes("spotify.com") || host.includes("podcasts.apple.com")) return "Podcast";
    return parsed.hostname.replace(/^www\./i, "");
  } catch {
    return "Website";
  }
}

const GENERIC_PUBLICATION_NAMES = new Set([
  "",
  "independent",
  "independent critic",
  "independent reviewer",
  "freelance",
  "freelance critic",
  "freelancer",
  "self-published",
  "self published",
  "personal blog",
  "none",
  "n/a",
]);

export function slugifyPublication(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function isGenericPublicationName(name: string | null | undefined): boolean {
  if (!name) return true;
  return GENERIC_PUBLICATION_NAMES.has(name.trim().toLowerCase());
}

export function getPublicationSlugForName(
  name: string | null | undefined
): string | null {
  if (isGenericPublicationName(name)) return null;
  const slug = slugifyPublication(name!.trim());
  return slug.length >= 2 ? slug : null;
}

/**
 * Appends referral attribution query parameters (`utm_source=thecinemontage&utm_medium=referral`)
 * to outbound critic review and publication links without overwriting existing UTM tags or hashes.
 */
export function withCriticReferralUtm(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return rawUrl;
    }
    if (!parsed.searchParams.has("utm_source")) {
      parsed.searchParams.set("utm_source", "thecinemontage");
    }
    if (!parsed.searchParams.has("utm_medium")) {
      parsed.searchParams.set("utm_medium", "referral");
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}
