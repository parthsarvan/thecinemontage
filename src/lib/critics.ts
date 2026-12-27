export function extractSafeUrls(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const matches = raw.match(/https?:\/\/[^\s,;<>()"']+/gi) ?? [];
  const unique = new Set<string>();
  for (const m of matches) {
    const cleaned = m.replace(/[.,;!?)]+$/, "");
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        unique.add(parsed.toString());
      }
    } catch {
      // ignore invalid URLs
    }
  }
  return Array.from(unique).slice(0, 3);
}
