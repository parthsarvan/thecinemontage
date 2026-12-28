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
