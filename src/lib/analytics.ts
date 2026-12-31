import { prisma } from "./prisma";

const BOT_UA_REGEX =
  /bot|crawler|spider|slurp|bingpreview|facebookexternalhit|whatsapp|telegrambot|discordbot|linkedinbot|twitterbot|slackbot|applebot|semrush|ahrefs|mj12bot|dotbot|bytespider|petalbot|gptbot|claudebot|anthropic|headlesschrome|phantomjs|lighthouse|pingdom|uptimerobot|curl\/|wget\/|python-requests|go-http-client|scrapy|axios\//i;

export function isBotUserAgent(ua: string | null | undefined): boolean {
  if (!ua) return true;
  return BOT_UA_REGEX.test(ua);
}

export function isNativeIosAppUserAgent(ua: string | null | undefined): boolean {
  if (!ua) return false;
  return /theCineMontage|CFNetwork/i.test(ua);
}

export function detectDeviceCategory(ua: string | null | undefined): string {
  if (!ua) return "Web Desktop";
  if (isNativeIosAppUserAgent(ua)) return "iOS App";
  if (/ipad|tablet|playbook|silk/i.test(ua)) return "Web Tablet";
  if (/mobi|iphone|ipod|android.*mobile|windows phone/i.test(ua)) {
    return "Web Mobile";
  }
  return "Web Desktop";
}

export function normalizePageBucket(pathname: string): {
  bucket: string;
  titleSlug?: string;
  memberId?: string;
} | null {
  const clean = pathname.split("?")[0].split("#")[0].trim() || "/";
  if (
    clean.startsWith("/admin") ||
    clean.startsWith("/api") ||
    clean.startsWith("/_next") ||
    clean.startsWith("/.well-known")
  ) {
    return null;
  }

  if (clean === "/") return { bucket: "/" };
  if (clean.startsWith("/title/")) {
    const slug = clean.slice("/title/".length).split("/")[0]?.trim();
    if (slug && slug.length <= 140) {
      return { bucket: "/title/[slug]", titleSlug: slug };
    }
    return { bucket: "/title/[slug]" };
  }
  if (clean.startsWith("/member/")) {
    const id = clean.slice("/member/".length).split("/")[0]?.trim();
    if (id && id.length <= 64) {
      return { bucket: "/member/[id]", memberId: id };
    }
    return { bucket: "/member/[id]" };
  }

  const known = [
    "/movies",
    "/series",
    "/book-tickets",
    "/critics",
    "/explore",
    "/why-cinemontage",
    "/methodology",
    "/for-critics",
    "/founder",
    "/wrapped",
    "/account",
    "/privacy",
  ];
  for (const k of known) {
    if (clean === k || clean.startsWith(`${k}/`)) {
      return { bucket: k };
    }
  }
  return { bucket: "/other" };
}

export function normalizeReferrerHost(referrer: string | null | undefined): string {
  const raw = (referrer ?? "").trim();
  if (!raw) return "Direct";
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    if (!host || host === "thecinemontage.com" || host.endsWith(".thecinemontage.com") || host === "localhost") {
      return "Internal";
    }
    if (host === "t.co" || host === "twitter.com" || host === "x.com") return "x.com";
    if (host.endsWith("google.com") || host.includes(".google.")) return "google.com";
    if (host === "l.instagram.com" || host === "instagram.com") return "instagram.com";
    if (host === "l.facebook.com" || host === "m.facebook.com" || host === "facebook.com") return "facebook.com";
    if (host === "l.threads.net" || host === "threads.net" || host === "threads.com") return "threads.com";
    if (host === "bsky.app") return "bsky.app";
    if (host === "youtu.be" || host === "m.youtube.com" || host === "youtube.com") return "youtube.com";
    if (host === "bing.com") return "bing.com";
    if (host === "duckduckgo.com") return "duckduckgo.com";
    return host.slice(0, 80);
  } catch {
    return "Direct";
  }
}

export function todayUtcDay(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Atomically increments cookieless aggregated daily traffic counters (zero PII, zero IPs stored).
 */
export async function recordTrafficHits(
  entries: Array<{ kind: string; key: string }>
): Promise<void> {
  if (entries.length === 0) return;
  const day = todayUtcDay();

  // Dedupe identical (kind, key) pairs in a single call
  const unique = new Map<string, { kind: string; key: string }>();
  for (const e of entries) {
    if (!e.key) continue;
    unique.set(`${e.kind}:${e.key}`, e);
  }

  await Promise.all(
    Array.from(unique.values()).map(({ kind, key }) =>
      prisma.dailyTrafficStat.upsert({
        where: { day_kind_key: { day, kind, key } },
        create: { day, kind, key, views: 1 },
        update: { views: { increment: 1 } },
      })
    )
  );
}
