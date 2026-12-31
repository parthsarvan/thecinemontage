import zlib from "node:zlib";
import { prisma } from "./prisma";
import {
  isValidSteppedScore,
  snapToSteppedScale,
  type MediaType,
} from "./scoring";
import { recalculateTitleScores } from "./recalculateScores";
import {
  getApprovedCriticScopes,
  isUrlAllowedForScopes,
  normalizeCanonicalArticleUrl,
} from "./criticImporter";

export type ImportSourceFormat =
  | "LETTERBOXD_ZIP"
  | "LETTERBOXD_CSV"
  | "IMDB_CSV"
  | "EXCEL_XLSX"
  | "GENERIC_CSV";

export interface ParsedUserImportRow {
  rowKey: string;
  rawTitle: string;
  releaseYear: number | null;
  mediaTypeHint: MediaType | null;
  imdbId: string | null;
  originalRating: string;
  convertedScore: number;
  comment: string | null;
  externalReviewUrl: string | null;
  publishedAt: string | null;
}

export interface MatchedUserImportItem extends ParsedUserImportRow {
  titleId: string;
  titleSlug: string;
  matchedTitle: string;
  matchedType: MediaType;
  matchedReleaseYear: number;
  matchedPosterUrl: string;
  matchedIsUpcoming: boolean;
  lockedUpcoming: boolean;
  matchConfidence: "EXACT" | "HIGH";
  alreadyReviewed: boolean;
  existingScore: number | null;
}

export interface UnmatchedCriticCsvItem {
  rawTitle: string;
  releaseYear: number | null;
  mediaTypeHint: MediaType | null;
  originalRating: string;
  convertedScore: number;
  comment: string | null;
  externalReviewUrl: string | null;
  publishedAt?: string | null;
}

function parseSafeImportDate(raw?: string | null): Date | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Support YYYY-MM-DD cleanly at noon UTC so timezone conversion never shifts the calendar day
  const ymd = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const d = ymd
    ? new Date(Date.UTC(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]), 12, 0, 0))
    : new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  const minMs = Date.UTC(1990, 0, 1);
  const maxMs = Date.now() + 24 * 60 * 60 * 1000;
  if (d.getTime() < minMs || d.getTime() > maxMs) return null;
  return d;
}

export interface UserImportScanResult {
  sourceFormat: ImportSourceFormat;
  sourceLabel: string;
  totalRowsParsed: number;
  matched: MatchedUserImportItem[];
  unmatchedCount: number;
  unmatchedSample: Array<{ title: string; year: number | null }>;
  unmatchedForCriticQueue?: UnmatchedCriticCsvItem[];
  skippedNoScoreCount: number;
  lockedUpcomingCount: number;
}

const MAX_ZIP_ENTRIES = 40;
const MAX_UNCOMPRESSED_BYTES = 18 * 1024 * 1024;
const MAX_PARSED_ROWS = 1500;

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) =>
      String.fromCharCode(parseInt(h, 16))
    );
}

/**
 * Pure Node.js ZIP archive extractor using built-in zlib (zero external deps).
 * Works for both Letterboxd export `.zip` archives and Excel `.xlsx` workbooks.
 */
function extractZipEntries(buf: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>();
  if (buf.length < 22) {
    throw new Error("File is too small to be a valid ZIP/Excel archive.");
  }

  // Locate End of Central Directory (EOCD) signature 0x06054b50 from end
  const searchStart = Math.max(0, buf.length - 65557);
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= searchStart; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error("Invalid ZIP or Excel (.xlsx) archive.");
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  if (totalEntries > 500) {
    throw new Error("Archive contains too many files.");
  }

  let cursor = cdOffset;
  let totalUncompressed = 0;
  let extractedCount = 0;

  for (let i = 0; i < totalEntries && extractedCount < MAX_ZIP_ENTRIES; i++) {
    if (cursor + 46 > buf.length) break;
    if (buf.readUInt32LE(cursor) !== 0x02014b50) break;

    const method = buf.readUInt16LE(cursor + 10);
    const compressedSize = buf.readUInt32LE(cursor + 20);
    const uncompressedSize = buf.readUInt32LE(cursor + 24);
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    const localHeaderOffset = buf.readUInt32LE(cursor + 42);

    const name = buf
      .subarray(cursor + 46, cursor + 46 + nameLen)
      .toString("utf8");
    cursor += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith("/")) continue;
    // Only extract needed files to stay fast and memory-safe
    const lower = name.toLowerCase();
    const isWanted =
      lower.endsWith(".csv") ||
      lower === "xl/sharedstrings.xml" ||
      /^xl\/worksheets\/sheet\d+\.xml$/.test(lower);
    if (!isWanted) continue;

    if (
      uncompressedSize > MAX_UNCOMPRESSED_BYTES ||
      totalUncompressed + uncompressedSize > MAX_UNCOMPRESSED_BYTES
    ) {
      throw new Error("Archive exceeds maximum safe uncompressed size (18 MB).");
    }

    if (localHeaderOffset + 30 > buf.length) continue;
    if (buf.readUInt32LE(localHeaderOffset) !== 0x04034b50) continue;

    const localNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > buf.length) continue;

    const rawSlice = buf.subarray(dataStart, dataEnd);
    let out: Buffer;
    if (method === 0) {
      out = Buffer.from(rawSlice);
    } else if (method === 8) {
      out = zlib.inflateRawSync(rawSlice, {
        maxOutputLength: MAX_UNCOMPRESSED_BYTES,
      });
    } else {
      continue;
    }

    totalUncompressed += out.length;
    extractedCount++;
    entries.set(name, out);
  }

  return entries;
}

/**
 * RFC-4180 compliant CSV parser handling quoted fields, embedded newlines,
 * escaped quotes (""), and UTF-8 BOM.
 */
export function parseCsvMatrix(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r") {
      if (clean[i + 1] === "\n") i++;
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) rows.push(row);
  return rows;
}

function colLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

/**
 * Parses the first worksheet of an Excel `.xlsx` file into a 2D string matrix
 * without needing any external npm package.
 */
function parseXlsxMatrix(entries: Map<string, Buffer>): string[][] {
  const sharedStrings: string[] = [];
  const ssBuf = entries.get("xl/sharedStrings.xml");
  if (ssBuf) {
    const ssXml = ssBuf.toString("utf8");
    const siBlocks = ssXml.match(/<si\b[^>]*>[\s\S]*?<\/si>/gi) ?? [];
    for (const block of siBlocks) {
      const tMatches = Array.from(block.matchAll(/<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/gi));
      const joined = tMatches.map((m) => decodeXmlEntities(m[1])).join("");
      sharedStrings.push(joined);
    }
  }

  const sheetEntry =
    entries.get("xl/worksheets/sheet1.xml") ??
    Array.from(entries.entries()).find(([k]) =>
      /^xl\/worksheets\/sheet\d+\.xml$/i.test(k)
    )?.[1];
  if (!sheetEntry) {
    throw new Error("Could not locate a worksheet inside the Excel (.xlsx) file.");
  }

  const sheetXml = sheetEntry.toString("utf8");
  const rows: string[][] = [];
  const rowBlocks = sheetXml.match(/<row\b[^>]*>[\s\S]*?<\/row>/gi) ?? [];

  for (const rowBlock of rowBlocks) {
    const rowCells: string[] = [];
    const cellBlocks = rowBlock.match(/<c\b[^>]*>[\s\S]*?<\/c>/gi) ?? [];
    for (const cell of cellBlocks) {
      const refMatch = cell.match(/\br="([A-Z]+)\d+"/i);
      const colIdx = refMatch
        ? colLettersToIndex(refMatch[1].toUpperCase())
        : rowCells.length;
      const typeMatch = cell.match(/\bt="([^"]+)"/i);
      const cellType = typeMatch?.[1] ?? "";

      let value = "";
      if (cellType === "s") {
        const vMatch = cell.match(/<v>([\s\S]*?)<\/v>/i);
        const idx = vMatch ? parseInt(vMatch[1].trim(), 10) : -1;
        value = idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : "";
      } else if (cellType === "inlineStr") {
        const tMatches = Array.from(cell.matchAll(/<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/gi));
        value = tMatches.map((m) => decodeXmlEntities(m[1])).join("");
      } else {
        const vMatch = cell.match(/<v>([\s\S]*?)<\/v>/i);
        value = vMatch ? decodeXmlEntities(vMatch[1].trim()) : "";
      }

      while (rowCells.length < colIdx) rowCells.push("");
      rowCells[colIdx] = value.trim();
    }

    if (rowCells.some((c) => c.length > 0)) {
      rows.push(rowCells);
    }
  }

  return rows;
}

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function normalizeTitleForKey(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’'`]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function parseMediaTypeHint(raw: string | undefined): MediaType | null {
  if (!raw) return null;
  const s = raw.toLowerCase().trim();
  if (!s) return null;
  if (/(tv|series|mini|show|episode|season|anime)/i.test(s) && !/tv\s*movie/i.test(s)) {
    return "TV_SERIES";
  }
  if (/(movie|film|feature|short|video|tv\s*movie)/i.test(s)) {
    return "MOVIE";
  }
  return null;
}

/**
 * Parses flexible score formats from Letterboxd (0.5–5), IMDb (1–10),
 * Rotten Tomatoes / custom sheets (X/5, X/10, XX%, A-F grades).
 */
function parseFlexibleScore(
  rawScore: string,
  scaleHint: "5" | "10" | "AUTO"
): { originalRating: string; convertedScore: number } | null {
  const s = rawScore.trim();
  if (!s) return null;

  // Explicit X/5 or X out of 5
  const m5 = s.match(/^(\d+(?:\.\d+)?)\s*(?:\/|out of)\s*5(?:\s*stars?)?$/i);
  if (m5) {
    const val = parseFloat(m5[1]);
    if (Number.isFinite(val) && val >= 0 && val <= 5) {
      return { originalRating: `${val}/5`, convertedScore: snapToSteppedScale(val) };
    }
  }

  // Explicit X/10 or X out of 10
  const m10 = s.match(/^(\d+(?:\.\d+)?)\s*(?:\/|out of)\s*10$/i);
  if (m10) {
    const val = parseFloat(m10[1]);
    if (Number.isFinite(val) && val >= 0 && val <= 10) {
      return { originalRating: `${val}/10`, convertedScore: snapToSteppedScale(val / 2) };
    }
  }

  // Explicit X/4
  const m4 = s.match(/^(\d+(?:\.\d+)?)\s*(?:\/|out of)\s*4$/i);
  if (m4) {
    const val = parseFloat(m4[1]);
    if (Number.isFinite(val) && val >= 0 && val <= 4) {
      return {
        originalRating: `${val}/4`,
        convertedScore: snapToSteppedScale((val / 4) * 5),
      };
    }
  }

  // Percentage (e.g. "85%" or "85/100")
  const mPct = s.match(/^(\d{1,3})\s*(?:%|\/\s*100)$/);
  if (mPct) {
    const val = parseInt(mPct[1], 10);
    if (Number.isFinite(val) && val >= 0 && val <= 100) {
      return {
        originalRating: `${val}%`,
        convertedScore: snapToSteppedScale(val / 20),
      };
    }
  }

  // Letter grade (A+, A, A-, B+, ..., F)
  const mGrade = s.match(/^([ABCDF][+-]?)$/i);
  if (mGrade) {
    const g = mGrade[1].toUpperCase();
    const map: Record<string, number> = {
      "A+": 5.0,
      A: 4.5,
      "A-": 4.0,
      "B+": 3.7,
      B: 3.5,
      "B-": 3.0,
      "C+": 2.7,
      C: 2.5,
      "C-": 2.0,
      "D+": 1.7,
      D: 1.3,
      "D-": 1.0,
      F: 0.5,
    };
    if (map[g] !== undefined) {
      return {
        originalRating: `Grade ${g}`,
        convertedScore: snapToSteppedScale(map[g]),
      };
    }
  }

  // Unicode stars (★★★★½)
  const mStars = s.match(/^([★⭐](?:\s*[★⭐]){0,4}(?:\s*½)?)$/);
  if (mStars) {
    const full = (mStars[1].match(/[★⭐]/g) ?? []).length;
    const half = mStars[1].includes("½") ? 0.5 : 0;
    const total = Math.min(5, full + half);
    if (total > 0) {
      return {
        originalRating: `${total}/5`,
        convertedScore: snapToSteppedScale(total),
      };
    }
  }

  // Bare number
  const num = Number(s);
  if (Number.isFinite(num) && num >= 0) {
    if (scaleHint === "10" && num <= 10) {
      return {
        originalRating: `${num}/10`,
        convertedScore: snapToSteppedScale(num / 2),
      };
    }
    if (scaleHint === "5" && num <= 5) {
      return {
        originalRating: `${num}/5`,
        convertedScore: snapToSteppedScale(num),
      };
    }
    if (num <= 5) {
      return {
        originalRating: `${num}/5`,
        convertedScore: snapToSteppedScale(num),
      };
    }
    if (num <= 10) {
      return {
        originalRating: `${num}/10`,
        convertedScore: snapToSteppedScale(num / 2),
      };
    }
    if (num <= 100) {
      return {
        originalRating: `${num}%`,
        convertedScore: snapToSteppedScale(num / 20),
      };
    }
  }

  return null;
}

const MAX_REVIEW_COMMENT_CHARS = 10000;

function cleanCommentText(raw: string | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/<[^>]+>/g, " ")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!cleaned) return null;
  if (cleaned.length <= MAX_REVIEW_COMMENT_CHARS) return cleaned;

  // Sentence-safe / word-safe truncation so long essays never cut off mid-word
  const slice = cleaned.slice(0, MAX_REVIEW_COMMENT_CHARS);
  const sentenceEnd = Math.max(
    slice.lastIndexOf(". "),
    slice.lastIndexOf("! "),
    slice.lastIndexOf("? "),
    slice.lastIndexOf(".\n")
  );
  if (sentenceEnd >= MAX_REVIEW_COMMENT_CHARS - 600) {
    return slice.slice(0, sentenceEnd + 1).trimEnd();
  }
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace > MAX_REVIEW_COMMENT_CHARS - 200 ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[,;:\-–—]+$/, "").trimEnd()}…`;
}

function parseTableToRows(
  matrix: string[][],
  sourceHint: "LETTERBOXD" | "IMDB" | "GENERIC"
): {
  rows: ParsedUserImportRow[];
  detectedFormat: "LETTERBOXD_CSV" | "IMDB_CSV" | "GENERIC_CSV";
  skippedNoScoreCount: number;
} {
  if (matrix.length < 2) {
    return { rows: [], detectedFormat: "GENERIC_CSV", skippedNoScoreCount: 0 };
  }

  const headers = matrix[0].map(normalizeHeader);
  const findCol = (aliases: string[]): number =>
    headers.findIndex((h) => aliases.includes(h));

  const isImdb =
    headers.includes("const") &&
    (headers.includes("your rating") || headers.includes("imdb rating"));
  const isLetterboxd =
    headers.includes("letterboxd uri") ||
    (headers.includes("name") &&
      headers.includes("year") &&
      headers.includes("rating") &&
      sourceHint !== "IMDB");

  const titleIdx = findCol([
    "title",
    "name",
    "movie",
    "film",
    "show",
    "series",
    "movie title",
    "film title",
  ]);
  const yearIdx = findCol(["year", "release year", "release_year"]);
  const typeIdx = findCol(["title type", "type", "media type", "kind", "format"]);
  const imdbIdx = findCol(["const", "imdb", "imdb id", "imdbid", "imdb_id"]);
  const scoreIdx = findCol([
    "your rating",
    "rating",
    "score",
    "my rating",
    "stars",
    "grade",
    "verdict score",
  ]);
  const reviewIdx = findCol([
    "review",
    "comment",
    "notes",
    "thoughts",
    "verdict",
    "excerpt",
    "my review",
  ]);
  const urlIdx = findCol([
    "review url",
    "review link",
    "article url",
    "external url",
    "external review url",
    "link",
  ]);
  const dateIdx = findCol([
    "watched date",
    "date rated",
    "published_utc",
    "published at",
    "published",
    "review date",
    "date reviewed",
    "date",
  ]);

  if (titleIdx === -1 && imdbIdx === -1) {
    throw new Error(
      "Could not find a Title column. Make sure the first row has headers like Title, Year, Score (or use our downloadable CSV template)."
    );
  }
  if (scoreIdx === -1) {
    throw new Error(
      "Could not find a Score or Rating column (e.g. Rating, Your Rating, Score)."
    );
  }

  // Detect whether generic numeric scores look like 1-10 scale across the sheet
  let scaleHint: "5" | "10" | "AUTO" = isImdb
    ? "10"
    : isLetterboxd
      ? "5"
      : "AUTO";
  if (scaleHint === "AUTO") {
    let maxBareNumber = 0;
    for (let i = 1; i < Math.min(matrix.length, 200); i++) {
      const cell = (matrix[i][scoreIdx] ?? "").trim();
      if (/^\d+(?:\.\d+)?$/.test(cell)) {
        const n = Number(cell);
        if (n > maxBareNumber) maxBareNumber = n;
      }
    }
    if (maxBareNumber > 5 && maxBareNumber <= 10) {
      scaleHint = "10";
    }
  }

  const parsed: ParsedUserImportRow[] = [];
  let skippedNoScoreCount = 0;

  for (let i = 1; i < matrix.length && parsed.length < MAX_PARSED_ROWS; i++) {
    const line = matrix[i];
    const rawTitle = titleIdx >= 0 ? (line[titleIdx] ?? "").trim() : "";
    const rawImdb = imdbIdx >= 0 ? (line[imdbIdx] ?? "").trim() : "";
    const imdbId = /^tt\d{5,12}$/i.test(rawImdb) ? rawImdb.toLowerCase() : null;
    if (!rawTitle && !imdbId) continue;

    const rawScore = (line[scoreIdx] ?? "").trim();
    const scoreInfo = parseFlexibleScore(rawScore, scaleHint);
    if (!scoreInfo) {
      skippedNoScoreCount++;
      continue;
    }

    const rawYear = yearIdx >= 0 ? (line[yearIdx] ?? "").trim() : "";
    const yearMatch = rawYear.match(/\b(19\d{2}|20\d{2})\b/);
    const releaseYear = yearMatch ? parseInt(yearMatch[1], 10) : null;

    const mediaTypeHint = isLetterboxd
      ? "MOVIE"
      : parseMediaTypeHint(typeIdx >= 0 ? line[typeIdx] : undefined);

    const comment = cleanCommentText(reviewIdx >= 0 ? line[reviewIdx] : undefined);
    const rawExternal = urlIdx >= 0 ? (line[urlIdx] ?? "").trim() : "";
    const externalReviewUrl = /^https?:\/\//i.test(rawExternal)
      ? rawExternal
      : null;
    const rawDate = dateIdx >= 0 ? (line[dateIdx] ?? "").trim() : "";
    const parsedDate = parseSafeImportDate(rawDate);
    const publishedAt = parsedDate ? parsedDate.toISOString() : null;

    parsed.push({
      rowKey: `${i}-${imdbId || normalizeTitleForKey(rawTitle)}-${releaseYear ?? ""}`,
      rawTitle: rawTitle || imdbId || "Untitled",
      releaseYear,
      mediaTypeHint,
      imdbId,
      originalRating: scoreInfo.originalRating,
      convertedScore: scoreInfo.convertedScore,
      comment,
      externalReviewUrl,
      publishedAt,
    });
  }

  const detectedFormat = isImdb
    ? "IMDB_CSV"
    : isLetterboxd
      ? "LETTERBOXD_CSV"
      : "GENERIC_CSV";

  return { rows: parsed, detectedFormat, skippedNoScoreCount };
}

/**
 * Parses an uploaded Letterboxd `.zip`, IMDb `.csv`, Letterboxd `.csv`,
 * Excel `.xlsx`, or custom `.csv` file and matches every rated row against
 * theCineMontage catalog.
 */
export async function scanUserImportFile(params: {
  userId: string;
  isCritic: boolean;
  fileName: string;
  fileBuffer: Buffer;
}): Promise<UserImportScanResult> {
  const lowerName = params.fileName.toLowerCase();
  const isZipMagic =
    params.fileBuffer.length >= 4 &&
    params.fileBuffer[0] === 0x50 &&
    params.fileBuffer[1] === 0x4b;

  let sourceFormat: ImportSourceFormat = "GENERIC_CSV";
  let sourceLabel = "CSV Spreadsheet";
  let parsedRows: ParsedUserImportRow[] = [];
  let skippedNoScoreCount = 0;

  if (lowerName.endsWith(".xlsx") || (isZipMagic && lowerName.endsWith(".xlsx"))) {
    const entries = extractZipEntries(params.fileBuffer);
    const matrix = parseXlsxMatrix(entries);
    const res = parseTableToRows(matrix, "GENERIC");
    parsedRows = res.rows;
    skippedNoScoreCount = res.skippedNoScoreCount;
    sourceFormat = "EXCEL_XLSX";
    sourceLabel =
      res.detectedFormat === "IMDB_CSV"
        ? "IMDb Excel Export"
        : res.detectedFormat === "LETTERBOXD_CSV"
          ? "Letterboxd Excel Export"
          : "Excel Workbook (.xlsx)";
  } else if (lowerName.endsWith(".zip") || isZipMagic) {
    const entries = extractZipEntries(params.fileBuffer);
    // Check if it's actually an xlsx renamed or a Letterboxd zip
    if (entries.has("xl/worksheets/sheet1.xml")) {
      const matrix = parseXlsxMatrix(entries);
      const res = parseTableToRows(matrix, "GENERIC");
      parsedRows = res.rows;
      skippedNoScoreCount = res.skippedNoScoreCount;
      sourceFormat = "EXCEL_XLSX";
      sourceLabel = "Excel Workbook (.xlsx)";
    } else {
      const findEntry = (suffix: string) =>
        Array.from(entries.entries()).find(([name]) =>
          name.toLowerCase().endsWith(suffix)
        )?.[1];

      const reviewsBuf = findEntry("reviews.csv");
      const ratingsBuf = findEntry("ratings.csv");
      const anyCsvBuf = Array.from(entries.entries()).find(([name]) =>
        name.toLowerCase().endsWith(".csv")
      )?.[1];

      if (!reviewsBuf && !ratingsBuf && !anyCsvBuf) {
        throw new Error(
          "No ratings.csv or reviews.csv found inside this ZIP file. Export your data from Letterboxd Settings → Data."
        );
      }

      // Merge reviews.csv (with written text!) + ratings.csv (star ratings without reviews)
      const merged = new Map<string, ParsedUserImportRow>();
      if (reviewsBuf) {
        const res = parseTableToRows(
          parseCsvMatrix(reviewsBuf.toString("utf8")),
          "LETTERBOXD"
        );
        skippedNoScoreCount += res.skippedNoScoreCount;
        for (const r of res.rows) {
          const key = `${normalizeTitleForKey(r.rawTitle)}|${r.releaseYear ?? ""}`;
          merged.set(key, r);
        }
      }
      if (ratingsBuf) {
        const res = parseTableToRows(
          parseCsvMatrix(ratingsBuf.toString("utf8")),
          "LETTERBOXD"
        );
        skippedNoScoreCount += res.skippedNoScoreCount;
        for (const r of res.rows) {
          const key = `${normalizeTitleForKey(r.rawTitle)}|${r.releaseYear ?? ""}`;
          if (!merged.has(key)) {
            merged.set(key, r);
          }
        }
      }
      if (!reviewsBuf && !ratingsBuf && anyCsvBuf) {
        const res = parseTableToRows(
          parseCsvMatrix(anyCsvBuf.toString("utf8")),
          "GENERIC"
        );
        skippedNoScoreCount += res.skippedNoScoreCount;
        for (const r of res.rows) {
          const key = `${r.imdbId || normalizeTitleForKey(r.rawTitle)}|${r.releaseYear ?? ""}`;
          if (!merged.has(key)) merged.set(key, r);
        }
      }

      parsedRows = Array.from(merged.values()).slice(0, MAX_PARSED_ROWS);
      sourceFormat = "LETTERBOXD_ZIP";
      sourceLabel =
        reviewsBuf && ratingsBuf
          ? "Letterboxd Export (.zip — Reviews + Ratings merged)"
          : reviewsBuf
            ? "Letterboxd Reviews (.zip)"
            : "Letterboxd Ratings (.zip)";
    }
  } else {
    const csvText = params.fileBuffer.toString("utf8");
    const matrix = parseCsvMatrix(csvText);
    const res = parseTableToRows(matrix, "GENERIC");
    parsedRows = res.rows;
    skippedNoScoreCount = res.skippedNoScoreCount;
    sourceFormat = res.detectedFormat;
    sourceLabel =
      res.detectedFormat === "IMDB_CSV"
        ? "IMDb Ratings Export (CSV)"
        : res.detectedFormat === "LETTERBOXD_CSV"
          ? "Letterboxd Export (CSV)"
          : "CSV Spreadsheet";
  }

  if (parsedRows.length === 0) {
    throw new Error(
      "No rated movies or TV series were found in this file. Make sure rows have a Title and a numeric Score/Rating."
    );
  }

  // Load catalog titles + user's existing reviews in parallel
  const [catalogTitles, existingReviews] = await Promise.all([
    prisma.title.findMany({
      select: {
        id: true,
        slug: true,
        imdbId: true,
        title: true,
        type: true,
        releaseYear: true,
        posterUrl: true,
        isUpcoming: true,
      },
    }),
    prisma.roomReview.findMany({
      where: { userId: params.userId, seasonNumber: 0 },
      select: { titleId: true, score: true },
    }),
  ]);

  const existingByTitleId = new Map<string, number>();
  for (const rev of existingReviews) {
    existingByTitleId.set(rev.titleId, rev.score);
  }

  // Fast O(1) lookup indices: imdbId -> title, normalizedTitle -> titles[]
  const byImdbId = new Map<string, (typeof catalogTitles)[number]>();
  const byNormTitle = new Map<string, Array<(typeof catalogTitles)[number]>>();
  for (const t of catalogTitles) {
    if (t.imdbId) {
      byImdbId.set(t.imdbId.toLowerCase(), t);
    }
    const key = normalizeTitleForKey(t.title);
    const list = byNormTitle.get(key) ?? [];
    list.push(t);
    byNormTitle.set(key, list);
  }

  const matched: MatchedUserImportItem[] = [];
  const seenTitleIds = new Set<string>();
  const unmatchedSample: Array<{ title: string; year: number | null }> = [];
  const unmatchedForCriticQueue: UnmatchedCriticCsvItem[] = [];
  const seenUnmatchedKeys = new Set<string>();
  let unmatchedCount = 0;
  let lockedUpcomingCount = 0;

  for (const row of parsedRows) {
    let best: (typeof catalogTitles)[number] | null = null;
    let confidence: "EXACT" | "HIGH" = "HIGH";

    // 1. Exact IMDb ID match (100% deterministic!)
    if (row.imdbId && byImdbId.has(row.imdbId)) {
      best = byImdbId.get(row.imdbId)!;
      confidence = "EXACT";
    }

    // 2. Normalized exact title match (disambiguated by year & media type!)
    if (!best) {
      const norm = normalizeTitleForKey(row.rawTitle);
      const candidates = byNormTitle.get(norm) ?? [];
      if (candidates.length > 0) {
        const typeFiltered = row.mediaTypeHint
          ? candidates.filter((c) => c.type === row.mediaTypeHint)
          : candidates;
        const pool = typeFiltered.length > 0 ? typeFiltered : candidates;

        if (row.releaseYear !== null) {
          const exactYear = pool.find((c) => c.releaseYear === row.releaseYear);
          const nearYear = pool.find(
            (c) => Math.abs(c.releaseYear - row.releaseYear!) <= 1
          );
          best = exactYear ?? nearYear ?? null;
          confidence = exactYear ? "EXACT" : "HIGH";
        } else if (pool.length === 1) {
          best = pool[0];
          confidence = "HIGH";
        } else {
          // Multiple same-name titles with no year hint: pick newest non-upcoming
          best =
            [...pool].sort((a, b) => b.releaseYear - a.releaseYear)[0] ?? null;
          confidence = "HIGH";
        }
      }
    }

    if (!best) {
      unmatchedCount++;
      if (unmatchedSample.length < 15) {
        unmatchedSample.push({ title: row.rawTitle, year: row.releaseYear });
      }
      if (params.isCritic && unmatchedForCriticQueue.length < 400) {
        const uKey = `${normalizeTitleForKey(row.rawTitle)}|${row.releaseYear ?? ""}`;
        if (!seenUnmatchedKeys.has(uKey)) {
          seenUnmatchedKeys.add(uKey);
          unmatchedForCriticQueue.push({
            rawTitle: row.rawTitle,
            releaseYear: row.releaseYear,
            mediaTypeHint: row.mediaTypeHint,
            originalRating: row.originalRating,
            convertedScore: row.convertedScore,
            comment: row.comment,
            externalReviewUrl: row.externalReviewUrl,
            publishedAt: row.publishedAt,
          });
        }
      }
      continue;
    }

    // Deduplicate if the same movie appears twice in the file (keep first/richer row)
    if (seenTitleIds.has(best.id)) continue;
    seenTitleIds.add(best.id);

    const lockedUpcoming = best.isUpcoming && !params.isCritic;
    if (lockedUpcoming) lockedUpcomingCount++;

    const existingScore = existingByTitleId.get(best.id) ?? null;

    matched.push({
      ...row,
      titleId: best.id,
      titleSlug: best.slug,
      matchedTitle: best.title,
      matchedType: best.type as MediaType,
      matchedReleaseYear: best.releaseYear,
      matchedPosterUrl: best.posterUrl,
      matchedIsUpcoming: best.isUpcoming,
      lockedUpcoming,
      matchConfidence: confidence,
      alreadyReviewed: existingScore !== null,
      existingScore,
    });
  }

  return {
    sourceFormat,
    sourceLabel,
    totalRowsParsed: parsedRows.length,
    matched,
    unmatchedCount,
    unmatchedSample,
    ...(params.isCritic ? { unmatchedForCriticQueue } : {}),
    skippedNoScoreCount,
    lockedUpcomingCount,
  };
}

export interface PublishUserImportItem {
  titleId: string;
  score: number;
  comment?: string | null;
  externalReviewUrl?: string | null;
  publishedAt?: string | null;
}

export async function publishUserImportItems(params: {
  userId: string;
  isCritic: boolean;
  overwriteExisting: boolean;
  items: PublishUserImportItem[];
  unmatchedToQueue?: UnmatchedCriticCsvItem[];
}): Promise<{
  importedCount: number;
  updatedCount: number;
  skippedCount: number;
  queuedPendingCount: number;
}> {
  const safeItems = params.items.slice(0, 500);
  const safeUnmatched =
    params.isCritic && Array.isArray(params.unmatchedToQueue)
      ? params.unmatchedToQueue.slice(0, 400)
      : [];
  if (safeItems.length === 0 && safeUnmatched.length === 0) {
    return { importedCount: 0, updatedCount: 0, skippedCount: 0, queuedPendingCount: 0 };
  }

  const titleIds = Array.from(new Set(safeItems.map((i) => i.titleId)));
  const [titles, existingReviews, criticScopes] = await Promise.all([
    prisma.title.findMany({
      where: { id: { in: titleIds } },
      select: { id: true, isUpcoming: true },
    }),
    prisma.roomReview.findMany({
      where: {
        userId: params.userId,
        titleId: { in: titleIds },
        seasonNumber: 0,
      },
      select: { id: true, titleId: true },
    }),
    params.isCritic ? getApprovedCriticScopes(params.userId) : Promise.resolve([]),
  ]);

  const titleMap = new Map(titles.map((t) => [t.id, t]));
  const existingMap = new Map(existingReviews.map((r) => [r.titleId, r.id]));

  // Check cross-critic duplicate externalReviewUrl protection if any critic passed links
  const claimedByOthers = new Set<string>();
  if (params.isCritic && criticScopes.length > 0) {
    const otherReviews = await prisma.roomReview.findMany({
      where: {
        userId: { not: params.userId },
        externalReviewUrl: { not: null },
      },
      select: { externalReviewUrl: true },
    });
    for (const r of otherReviews) {
      if (r.externalReviewUrl) {
        claimedByOthers.add(normalizeCanonicalArticleUrl(r.externalReviewUrl));
      }
    }
  }

  let importedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  const touchedTitleIds = new Set<string>();

  for (const item of safeItems) {
    const title = titleMap.get(item.titleId);
    if (!title) {
      skippedCount++;
      continue;
    }

    // Enforce GMT release-date lock for regular users
    if (title.isUpcoming && !params.isCritic) {
      skippedCount++;
      continue;
    }

    if (typeof item.score !== "number" || !isValidSteppedScore(item.score)) {
      skippedCount++;
      continue;
    }

    const alreadyExists = existingMap.has(item.titleId);
    if (alreadyExists && !params.overwriteExisting) {
      skippedCount++;
      continue;
    }

    const comment = cleanCommentText(item.comment ?? undefined);

    // Only Approved Critics may attach an externalReviewUrl, strictly validated against their approved scopes
    let safeExternalUrl: string | null = null;
    if (params.isCritic && item.externalReviewUrl && criticScopes.length > 0) {
      try {
        const parsed = new URL(item.externalReviewUrl.trim());
        if (
          (parsed.protocol === "https:" || parsed.protocol === "http:") &&
          isUrlAllowedForScopes(parsed, criticScopes, true) &&
          !claimedByOthers.has(normalizeCanonicalArticleUrl(parsed.toString()))
        ) {
          safeExternalUrl = parsed.toString();
        }
      } catch {
        safeExternalUrl = null;
      }
    }

    const originalPublishedAt = parseSafeImportDate(item.publishedAt);

    await prisma.roomReview.upsert({
      where: {
        titleId_userId_seasonNumber: {
          titleId: item.titleId,
          userId: params.userId,
          seasonNumber: 0,
        },
      },
      update: {
        score: item.score,
        ...(comment !== null ? { comment } : {}),
        ...(safeExternalUrl ? { externalReviewUrl: safeExternalUrl } : {}),
        ...(originalPublishedAt ? { createdAt: originalPublishedAt } : {}),
      },
      create: {
        titleId: item.titleId,
        userId: params.userId,
        seasonNumber: 0,
        score: item.score,
        comment,
        externalReviewUrl: safeExternalUrl,
        ...(originalPublishedAt
          ? { createdAt: originalPublishedAt, updatedAt: originalPublishedAt }
          : {}),
      },
    });

    touchedTitleIds.add(item.titleId);
    if (alreadyExists) {
      updatedCount++;
    } else {
      importedCount++;
    }
  }

  // Recalculate aggregate Room / Critic scores in small parallel chunks
  const idsToRecalc = Array.from(touchedTitleIds);
  for (let i = 0; i < idsToRecalc.length; i += 15) {
    await Promise.all(
      idsToRecalc.slice(i, i + 15).map((id) => recalculateTitleScores(id))
    );
  }

  // Queue Approved Critics' unmatched CSV/Excel titles into Admin Studio Pending Queue
  // (never stores raw uploaded ZIP/CSV files — only clean review records so titles can be added later!)
  let queuedPendingCount = 0;
  if (params.isCritic && safeUnmatched.length > 0) {
    for (const u of safeUnmatched) {
      const cleanTitle = (u.rawTitle || "").trim();
      if (!cleanTitle || typeof u.convertedScore !== "number" || !isValidSteppedScore(u.convertedScore)) {
        continue;
      }

      let sourceUrl: string | null = null;
      if (u.externalReviewUrl && criticScopes.length > 0) {
        try {
          const parsed = new URL(u.externalReviewUrl.trim());
          if (
            (parsed.protocol === "https:" || parsed.protocol === "http:") &&
            isUrlAllowedForScopes(parsed, criticScopes, true) &&
            !claimedByOthers.has(normalizeCanonicalArticleUrl(parsed.toString()))
          ) {
            sourceUrl = parsed.toString();
          }
        } catch {
          sourceUrl = null;
        }
      }
      if (!sourceUrl) {
        const slugKey = normalizeTitleForKey(cleanTitle).replace(/\s+/g, "-").slice(0, 120) || "title";
        sourceUrl = `csv-import://${slugKey}${u.releaseYear ? `-${u.releaseYear}` : ""}`;
      }

      const cleanExcerpt = cleanCommentText(u.comment ?? undefined);
      const pendingPubDate = parseSafeImportDate(u.publishedAt);
      await prisma.pendingCriticImport.upsert({
        where: {
          userId_sourceUrl: {
            userId: params.userId,
            sourceUrl,
          },
        },
        update: {
          rawTitle: cleanTitle.slice(0, 240),
          extractedTitle: cleanTitle.slice(0, 200),
          mediaType: u.mediaTypeHint ?? null,
          releaseYear: u.releaseYear ?? null,
          originalRating: u.originalRating?.slice(0, 40) ?? null,
          score: u.convertedScore,
          ...(cleanExcerpt !== null ? { excerpt: cleanExcerpt } : {}),
          ...(pendingPubDate ? { publishedAt: pendingPubDate } : {}),
        },
        create: {
          userId: params.userId,
          sourceUrl,
          rawTitle: cleanTitle.slice(0, 240),
          extractedTitle: cleanTitle.slice(0, 200),
          mediaType: u.mediaTypeHint ?? null,
          seasonNumber: 0,
          releaseYear: u.releaseYear ?? null,
          originalRating: u.originalRating?.slice(0, 40) ?? null,
          score: u.convertedScore,
          excerpt: cleanExcerpt,
          publishedAt: pendingPubDate,
          status: "PENDING",
        },
      });
      queuedPendingCount++;
    }
  }

  return { importedCount, updatedCount, skippedCount, queuedPendingCount };
}
