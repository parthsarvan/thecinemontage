import { formatScore, getVerdict, type MediaType } from "./scoring";

const TMDB_API_BASE = "https://api.themoviedb.org/3";
const GEMINI_API_BASE =
  "https://generativelanguage.googleapis.com/v1beta/models";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

export class GeminiRateLimitError extends Error {
  constructor(message = "Gemini API rate limit reached.") {
    super(message);
    this.name = "GeminiRateLimitError";
  }
}

export interface ReviewGenerationInput {
  title: string;
  type: MediaType;
  releaseYear: number;
  language: string;
  runtime?: string | null;
  genres: string[];
  castMembers: string[];
  intro: string;
  foundersCutScore: number;
  tmdbId?: number | null;
  watchProviderNames?: string[];
  /** Optional quick founder bullet points to polish into a review */
  founderNotes?: string | null;
}

export interface GeneratedReviewResult {
  review: string;
  model: string;
  tmdbReviewCount: number;
  usedGoogleSearch: boolean;
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function getConfiguredGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
}

async function fetchTmdbReviewSnippets(
  tmdbId: number | null | undefined,
  type: MediaType
): Promise<string[]> {
  if (!tmdbId || Number.isNaN(tmdbId)) return [];
  const bearer = process.env.TMDB_READ_ACCESS_TOKEN?.trim();
  const apiKey = process.env.TMDB_API_KEY?.trim();
  if (!bearer && !apiKey) return [];

  const mediaPath = type === "TV_SERIES" ? "tv" : "movie";
  const url = new URL(`${TMDB_API_BASE}/${mediaPath}/${tmdbId}/reviews`);
  url.searchParams.set("language", "en-US");
  url.searchParams.set("page", "1");
  if (!bearer && apiKey) {
    url.searchParams.set("api_key", apiKey);
  }

  try {
    const res = await fetch(url.toString(), {
      headers: bearer
        ? {
            Authorization: `Bearer ${bearer}`,
            Accept: "application/json",
          }
        : { Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      results?: Array<{ author?: string; content?: string }>;
    };
    const items = data.results ?? [];
    return items
      .slice(0, 6)
      .map((r) =>
        String(r.content ?? "")
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 420)
      )
      .filter((s) => s.length >= 40);
  } catch {
    return [];
  }
}

function buildReviewPrompt(
  input: ReviewGenerationInput,
  tmdbSnippets: string[]
): string {
  const scoreStr = formatScore(input.foundersCutScore);
  const verdict = getVerdict(input.foundersCutScore, input.type);
  const mediaLabel = input.type === "TV_SERIES" ? "TV series" : "movie";

  const snippetsBlock =
    tmdbSnippets.length > 0
      ? `\nAudience & viewer notes (use ONLY to understand general reception — NEVER copy phrases or quote directly):\n${tmdbSnippets
          .map((s, i) => `${i + 1}. ${s}`)
          .join("\n")}\n`
      : "";

  const founderNotesBlock = input.founderNotes?.trim()
    ? `\nFounder's personal notes (prioritize these exact takeaways!):\n${input.founderNotes.trim()}\n`
    : "";

  return `You are writing an editorial review for theCineMontage, an ad-free movie & TV review platform for everyday movie lovers around the world.

Title: ${input.title} (${input.releaseYear})
Format: ${mediaLabel}
Language: ${input.language}
${input.runtime ? `Runtime: ${input.runtime}` : ""}
Genres: ${input.genres.slice(0, 5).join(", ") || "General"}
Cast: ${input.castMembers.slice(0, 6).join(", ") || "Not listed"}
Where to Watch: ${(input.watchProviderNames ?? []).slice(0, 4).join(", ") || "Theaters / Streaming"}
Synopsis: ${input.intro}
theCineMontage Score: ${scoreStr} / 5
theCineMontage Watch Call: ${verdict.message}
${snippetsBlock}${founderNotesBlock}
STRICT STYLE & QUALITY RULES:
1. Write in clear, simple, friendly everyday English — like a smart movie-loving friend who knows cinema. Avoid heavy film-school jargon or overly fancy words.
2. Length: 145 to 185 words total (fast 20-second read).
3. 100% original wording (0% plagiarism) and STRICTLY SPOILER-FREE (never spoil twists or endings).
4. NEVER mention other review sites or external scores (do NOT mention IMDb, Rotten Tomatoes, Metacritic, IGN, Letterboxd, TMDB, or percentages).
5. Your tone MUST honestly match the score (${scoreStr} / 5):
   - 4.0–5.0: Enthusiastic praise with at most one small nitpick.
   - 3.5–3.7: Clearly positive and theater/big-TV worthy, with a minor flaw.
   - 3.0–3.3: Balanced — enjoyable with noticeable flaws; works in theaters or at home.
   - 2.0–2.7: Honest critique — highlight 1-2 bright spots, explain clearly why it's better saved for the couch.
   - 0.0–1.7: Blunt and honest about why viewers should skip it.
6. Do NOT invent specific plot scenes you aren't sure about — stay grounded in the premise, cast, genre craft, and general reception.
7. Output PLAIN TEXT ONLY (no markdown asterisks **, no # headings, no quotes around the headline) in this EXACT structure:

<Short punchy headline under 85 characters, no period at the end>

<Paragraph 1: 3-4 clear sentences about the premise, performances, and how the movie/show feels to watch (pacing, visuals, action, music, or emotions).>

<Paragraph 2: 2-3 clear sentences on overall strengths, weak spots, and whether it is worth theaters/IMAX or better on the couch.>

The CineMontage Verdict
• What Works: <1 crisp sentence or phrase>
• What Doesn't: <1 crisp sentence or phrase>
• Final Call: ${scoreStr} / 5 — ${verdict.message}`;
}

function cleanGeneratedReview(
  raw: string,
  score: number,
  type: MediaType
): string {
  const scoreStr = formatScore(score);
  const verdict = getVerdict(score, type);

  let text = raw
    .replace(/\r\n/g, "\n")
    .replace(/^```[a-z]*\n?/i, "")
    .replace(/\n?```$/i, "")
    .replace(/\*\*/g, "")
    .replace(/^#+\s*/gm, "")
    .trim();

  // Normalize bullet symbols inside verdict block
  text = text.replace(/^[-*]\s+(What Works:|What Doesn['’]t:|Final Call:)/gim, "• $1");

  // Ensure exact Final Call line matches our stepped score + official verdict message
  const expectedFinalCall = `• Final Call: ${scoreStr} / 5 — ${verdict.message}`;
  if (/^•\s*Final Call:.*$/im.test(text)) {
    text = text.replace(/^•\s*Final Call:.*$/im, expectedFinalCall);
  } else if (/The CineMontage Verdict/i.test(text)) {
    text = `${text}\n${expectedFinalCall}`;
  } else {
    text = `${text}\n\nThe CineMontage Verdict\n${expectedFinalCall}`;
  }

  // Collapse 3+ consecutive newlines to 2
  text = text.replace(/\n{3,}/g, "\n\n").trim();
  return text;
}

async function callGeminiOnce(params: {
  apiKey: string;
  model: string;
  prompt: string;
  useGoogleSearch: boolean;
}): Promise<{ ok: boolean; status: number; text: string; errorMessage?: string }> {
  const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(params.model)}:generateContent?key=${encodeURIComponent(params.apiKey)}`;
  const body: Record<string, unknown> = {
    contents: [{ parts: [{ text: params.prompt }] }],
    generationConfig: {
      temperature: 0.65,
      maxOutputTokens: 700,
    },
  };
  if (params.useGoogleSearch) {
    body.tools = [{ google_search: {} }];
  }

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(35000),
  });

  const data = (await res.json().catch(() => ({}))) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
    error?: { message?: string; code?: number };
  };

  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      text: "",
      errorMessage: data.error?.message || `HTTP ${res.status}`,
    };
  }

  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .map((p) => p.text ?? "")
    .join("")
    .trim();

  return { ok: true, status: res.status, text };
}

export async function generateCineMontageReview(
  input: ReviewGenerationInput
): Promise<GeneratedReviewResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const model = getConfiguredGeminiModel();
  const tmdbSnippets = await fetchTmdbReviewSnippets(input.tmdbId, input.type);
  const prompt = buildReviewPrompt(input, tmdbSnippets);

  const preferSearch = process.env.GEMINI_ENABLE_SEARCH === "true";
  let usedGoogleSearch = false;

  let response = await callGeminiOnce({
    apiKey,
    model,
    prompt,
    useGoogleSearch: preferSearch,
  });

  if (response.ok && preferSearch) {
    usedGoogleSearch = true;
  } else if (!response.ok && preferSearch && response.status === 429) {
    // Graceful fallback if search grounding quota is exhausted on Free Tier
    response = await callGeminiOnce({
      apiKey,
      model,
      prompt,
      useGoogleSearch: false,
    });
  }

  if (!response.ok) {
    if (response.status === 429) {
      throw new GeminiRateLimitError(
        response.errorMessage || "Gemini rate limit reached."
      );
    }
    throw new Error(
      `Gemini review generation failed (${response.status}): ${response.errorMessage}`
    );
  }

  if (!response.text || response.text.length < 120) {
    throw new Error("Gemini returned an unexpectedly short review.");
  }

  const cleaned = cleanGeneratedReview(
    response.text,
    input.foundersCutScore,
    input.type
  );

  return {
    review: cleaned,
    model,
    tmdbReviewCount: tmdbSnippets.length,
    usedGoogleSearch,
  };
}
