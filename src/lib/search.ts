export interface SearchableTitleFields {
  title: string;
  intro?: string | null;
  language?: string | null;
  releaseYear?: number | null;
  genres?: string[];
  castMembers?: string[];
}

export function normalizeSearchText(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/['’`´]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function compactSearchText(normalized: string): string {
  return normalized.replace(/\s+/g, "");
}

function diceBigrams(str: string): Set<string> {
  const s = compactSearchText(str);
  const out = new Set<string>();
  if (s.length < 2) {
    if (s) out.add(s);
    return out;
  }
  for (let i = 0; i < s.length - 1; i++) {
    out.add(s.slice(i, i + 2));
  }
  return out;
}

function diceSimilarity(a: string, b: string): number {
  const setA = diceBigrams(a);
  const setB = diceBigrams(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const bg of setA) {
    if (setB.has(bg)) intersection++;
  }
  return (2 * intersection) / (setA.size + setB.size);
}

/**
 * Punctuation-insensitive, token-aware search scorer.
 * Handles natural phrasing like "Dune Part Two" -> "Dune: Part Two",
 * "Spiderman" -> "Spider-Man: Brand New Day", "Tom Holland 2026", etc.
 * Returns > 0 for genuine matches (higher = stronger relevance), or 0 for non-matches.
 */
export function scoreTitleSearchMatch(
  item: SearchableTitleFields,
  rawQuery: string
): number {
  const normQuery = normalizeSearchText(rawQuery);
  if (!normQuery) return 1;

  const tokens = normQuery.split(" ").filter(Boolean);
  if (tokens.length === 0) return 1;

  const normTitle = normalizeSearchText(item.title);
  const compactQuery = compactSearchText(normQuery);
  const compactTitle = compactSearchText(normTitle);

  // 1. Strongest title-only matches
  if (normTitle === normQuery || (compactQuery.length >= 3 && compactTitle === compactQuery)) {
    return 1000;
  }
  if (normTitle.startsWith(normQuery) || (compactQuery.length >= 4 && compactTitle.startsWith(compactQuery))) {
    return 750;
  }
  if (normTitle.includes(normQuery) || (compactQuery.length >= 4 && compactTitle.includes(compactQuery))) {
    return 550;
  }

  // 2. All tokens present in title (any order, ignoring colons/hyphens/punctuation!)
  const titleWords = normTitle.split(" ");
  const allTokensInTitle = tokens.every(
    (tok) =>
      normTitle.includes(tok) ||
      (tok.length >= 4 && compactTitle.includes(tok))
  );
  if (allTokensInTitle) {
    const prefixHits = tokens.filter((tok) =>
      titleWords.some((w) => w.startsWith(tok))
    ).length;
    return 380 + prefixHits * 20;
  }

  // 3. All tokens present across full metadata (title + cast + genres + language + year + intro)
  const castNorm = (item.castMembers ?? []).map(normalizeSearchText).join(" ");
  const genresNorm = (item.genres ?? []).map(normalizeSearchText).join(" ");
  const langNorm = normalizeSearchText(item.language ?? "");
  const yearStr = item.releaseYear ? String(item.releaseYear) : "";
  const introNorm = normalizeSearchText(item.intro ?? "");
  const fullHay = `${normTitle} ${castNorm} ${genresNorm} ${langNorm} ${yearStr} ${introNorm}`;
  const fullCompact = compactSearchText(`${normTitle} ${castNorm}`);

  const allTokensInMetadata = tokens.every(
    (tok) =>
      fullHay.includes(tok) ||
      (tok.length >= 4 && fullCompact.includes(tok))
  );
  if (allTokensInMetadata) {
    // Boost cast & genre matches higher than passing intro mentions
    const inPrimaryFields = tokens.every((tok) =>
      `${normTitle} ${castNorm} ${genresNorm} ${langNorm} ${yearStr}`.includes(tok)
    );
    return inPrimaryFields ? 220 : 120;
  }

  return 0;
}

/**
 * Fallback "Closest Matches" recommender for zero-result searches
 * (handles typos like "Avngers", extra words like "Dune Part 4", etc.).
 */
export function findClosestTitleMatches<T extends SearchableTitleFields>(
  items: T[],
  rawQuery: string,
  limit = 8
): T[] {
  const normQuery = normalizeSearchText(rawQuery);
  if (!normQuery || normQuery.length < 2) return [];

  const tokens = normQuery.split(" ").filter((t) => t.length >= 2);
  const scored: Array<{ item: T; score: number }> = [];

  for (const item of items) {
    const normTitle = normalizeSearchText(item.title);
    const castNorm = (item.castMembers ?? []).map(normalizeSearchText).join(" ");

    let score = 0;

    // Partial token hits in title or cast
    if (tokens.length > 0) {
      let titleTokenHits = 0;
      let castTokenHits = 0;
      for (const tok of tokens) {
        if (normTitle.includes(tok)) titleTokenHits++;
        else if (castNorm.includes(tok)) castTokenHits++;
      }
      if (titleTokenHits > 0) {
        score += (titleTokenHits / tokens.length) * 0.65;
      }
      if (castTokenHits > 0) {
        score += (castTokenHits / tokens.length) * 0.35;
      }
    }

    // Character-level bigram similarity for typo tolerance ("Avngers" -> "Avengers")
    const sim = diceSimilarity(normQuery, normTitle);
    score += sim * 0.85;

    if (score >= 0.36) {
      scored.push({ item, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.item);
}
