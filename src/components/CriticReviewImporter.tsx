"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Rss,
  Loader2,
  CheckCircle2,
  ExternalLink,
  Sparkles,
  AlertCircle,
  Check,
  Search,
  Clock,
  ArrowRight,
  Globe,
  ShieldCheck,
} from "lucide-react";
import {
  STEPPED_SCALE,
  formatScore,
  getVerdict,
  type MediaType,
} from "@/lib/scoring";

interface MatchedCandidate {
  sourceUrl: string;
  rawTitle: string;
  extractedTitle: string;
  inferredType: MediaType | null;
  seasonNumber: number;
  isSpoilerVariant: boolean;
  releaseYearHint: number | null;
  publishedAt: string | null;
  originalRating: string | null;
  convertedScore: number | null;
  excerpt: string;
  titleId: string;
  titleSlug: string;
  matchedTitle: string;
  matchedType: MediaType;
  matchedReleaseYear: number;
  matchedPosterUrl: string;
  matchedIsUpcoming: boolean;
  effectiveSeasonNumber: number;
  matchConfidence: "EXACT" | "HIGH";
  alreadyImported: boolean;
  existingScore: number | null;
}

interface UnmatchedCandidate {
  sourceUrl: string;
  rawTitle: string;
  extractedTitle: string;
  inferredType: MediaType | null;
  seasonNumber: number;
  releaseYearHint: number | null;
  publishedAt: string | null;
  originalRating: string | null;
  convertedScore: number | null;
  excerpt: string;
  alreadyQueued: boolean;
}

interface ScanResponse {
  normalizedSiteUrl: string;
  feedSource: string;
  categoriesUsed: string[];
  scannedPostsCount: number;
  totalAvailableOnSite: number | null;
  rangeStart: number;
  rangeEnd: number;
  matched: MatchedCandidate[];
  unmatched: UnmatchedCandidate[];
  skippedNonScreenCount: number;
}

interface RowEditState {
  selected: boolean;
  score: string; // "" if not set yet, else stringified stepped score
  excerpt: string;
}

interface ApprovedImportScopeItem {
  kind: "DOMAIN" | "AUTHOR_PATH";
  host: string;
  pathPrefix?: string;
  label: string;
  suggestedUrl: string;
}

interface CriticReviewImporterProps {
  publicationName: string | null;
  approvedDomains: string[];
  approvedScopes?: ApprovedImportScopeItem[];
  onImported: () => Promise<void> | void;
}

export function CriticReviewImporter({
  publicationName,
  approvedDomains,
  approvedScopes = [],
  onImported,
}: CriticReviewImporterProps) {
  const outletLabel = publicationName?.trim() || "your publication";

  const resolvedScopes: ApprovedImportScopeItem[] =
    approvedScopes.length > 0
      ? approvedScopes
      : approvedDomains.map((d) => ({
          kind: "DOMAIN",
          host: d,
          label: d,
          suggestedUrl: `https://${d}`,
        }));

  const [siteUrl, setSiteUrl] = useState(
    resolvedScopes.length > 0 ? resolvedScopes[0].suggestedUrl : ""
  );
  const [maxPosts, setMaxPosts] = useState<number>(100);
  const [offset, setOffset] = useState<number>(0);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScanResponse | null>(null);

  const [activeTab, setActiveTab] = useState<"matched" | "unmatched">("matched");
  const [searchFilter, setSearchFilter] = useState("");

  const [matchedEdits, setMatchedEdits] = useState<Record<string, RowEditState>>({});
  const [selectedUnmatchedUrls, setSelectedUnmatchedUrls] = useState<Record<string, boolean>>({});
  const [consentAccepted, setConsentAccepted] = useState(false);

  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishSummary, setPublishSummary] = useState<{
    importedCount: number;
    updatedCount: number;
    queuedCount: number;
  } | null>(null);

  const rowKey = (m: MatchedCandidate) => `${m.titleId}:${m.effectiveSeasonNumber}`;

  const runScan = async (nextOffset: number, nextMaxPosts: number) => {
    if (!siteUrl.trim()) return;
    setScanning(true);
    setScanError(null);
    setPublishError(null);
    setPublishSummary(null);
    setConsentAccepted(false);

    try {
      const res = await fetch("/api/account/critic-import/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: siteUrl.trim(),
          maxPosts: nextMaxPosts,
          offset: nextOffset,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setScanError(data.error || "Could not scan your review feed.");
        return;
      }

      const scanned = data as ScanResponse;
      setScanResult(scanned);
      setActiveTab("matched");
      setSearchFilter("");

      const initialEdits: Record<string, RowEditState> = {};
      for (const m of scanned.matched) {
        const key = rowKey(m);
        const defaultScore =
          m.convertedScore !== null
            ? String(m.convertedScore)
            : m.existingScore !== null
              ? String(m.existingScore)
              : "";
        initialEdits[key] = {
          // Pre-select matched reviews that have a detected score and aren't already imported
          selected: !m.alreadyImported && defaultScore !== "",
          score: defaultScore,
          excerpt: m.excerpt,
        };
      }
      setMatchedEdits(initialEdits);

      const initialUnmatched: Record<string, boolean> = {};
      for (const u of scanned.unmatched) {
        initialUnmatched[u.sourceUrl] = false;
      }
      setSelectedUnmatchedUrls(initialUnmatched);
    } catch {
      setScanError("Network error while scanning website feed.");
    } finally {
      setScanning(false);
    }
  };

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    await runScan(offset, maxPosts);
  };

  const filteredMatched = useMemo(() => {
    if (!scanResult) return [];
    const q = searchFilter.trim().toLowerCase();
    if (!q) return scanResult.matched;
    return scanResult.matched.filter(
      (m) =>
        m.matchedTitle.toLowerCase().includes(q) ||
        m.rawTitle.toLowerCase().includes(q)
    );
  }, [scanResult, searchFilter]);

  const filteredUnmatched = useMemo(() => {
    if (!scanResult) return [];
    const q = searchFilter.trim().toLowerCase();
    if (!q) return scanResult.unmatched;
    return scanResult.unmatched.filter(
      (u) =>
        u.extractedTitle.toLowerCase().includes(q) ||
        u.rawTitle.toLowerCase().includes(q)
    );
  }, [scanResult, searchFilter]);

  const selectedPublishItems = useMemo(() => {
    if (!scanResult) return [];
    return scanResult.matched.filter((m) => {
      const edit = matchedEdits[rowKey(m)];
      return edit?.selected && edit.score !== "";
    });
  }, [scanResult, matchedEdits]);

  const selectedQueueItems = useMemo(() => {
    if (!scanResult) return [];
    return scanResult.unmatched.filter((u) => Boolean(selectedUnmatchedUrls[u.sourceUrl]));
  }, [scanResult, selectedUnmatchedUrls]);

  const selectAllReadyMatched = (checked: boolean) => {
    if (!scanResult) return;
    setMatchedEdits((prev) => {
      const next = { ...prev };
      for (const m of filteredMatched) {
        const key = rowKey(m);
        const curr = next[key];
        if (!curr) continue;
        next[key] = {
          ...curr,
          selected: checked ? curr.score !== "" : false,
        };
      }
      return next;
    });
  };

  const selectAllUnmatched = (checked: boolean) => {
    if (!scanResult) return;
    setSelectedUnmatchedUrls((prev) => {
      const next = { ...prev };
      for (const u of filteredUnmatched) {
        if (!u.alreadyQueued) {
          next[u.sourceUrl] = checked;
        }
      }
      return next;
    });
  };

  const handlePublish = async () => {
    if (!scanResult) return;
    if (selectedPublishItems.length === 0 && selectedQueueItems.length === 0) {
      setPublishError("Select at least one review (with a 0–5 score) to import.");
      return;
    }
    if (!consentAccepted) {
      setPublishError("Please confirm the consent checkbox before importing.");
      return;
    }

    setPublishing(true);
    setPublishError(null);
    setPublishSummary(null);

    try {
      const items = selectedPublishItems.map((m) => {
        const edit = matchedEdits[rowKey(m)];
        return {
          titleId: m.titleId,
          seasonNumber: m.effectiveSeasonNumber,
          score: Number(edit.score),
          excerpt: edit.excerpt.trim(),
          externalReviewUrl: m.sourceUrl,
          publishedAt: m.publishedAt,
        };
      });

      const queueUnmatched = selectedQueueItems.map((u) => ({
        sourceUrl: u.sourceUrl,
        rawTitle: u.rawTitle,
        extractedTitle: u.extractedTitle,
        mediaType: u.inferredType,
        seasonNumber: u.seasonNumber,
        releaseYear: u.releaseYearHint,
        originalRating: u.originalRating,
        score: u.convertedScore,
        excerpt: u.excerpt,
        publishedAt: u.publishedAt,
      }));

      const res = await fetch("/api/account/critic-import/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items, queueUnmatched }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPublishError(data.error || "Could not import reviews.");
        return;
      }

      setPublishSummary({
        importedCount: data.importedCount ?? 0,
        updatedCount: data.updatedCount ?? 0,
        queuedCount: data.queuedCount ?? 0,
      });

      // Mark published & queued rows in local preview state
      const publishedKeys = new Set(items.map((i) => `${i.titleId}:${i.seasonNumber}`));
      const queuedUrls = new Set(queueUnmatched.map((q) => q.sourceUrl));

      setScanResult((prev) =>
        prev
          ? {
              ...prev,
              matched: prev.matched.map((m) =>
                publishedKeys.has(rowKey(m))
                  ? {
                      ...m,
                      alreadyImported: true,
                      existingScore: Number(matchedEdits[rowKey(m)]?.score ?? m.existingScore),
                    }
                  : m
              ),
              unmatched: prev.unmatched.map((u) =>
                queuedUrls.has(u.sourceUrl) ? { ...u, alreadyQueued: true } : u
              ),
            }
          : prev
      );

      setMatchedEdits((prev) => {
        const next = { ...prev };
        for (const k of publishedKeys) {
          if (next[k]) next[k] = { ...next[k], selected: false };
        }
        return next;
      });
      setSelectedUnmatchedUrls((prev) => {
        const next = { ...prev };
        for (const url of queuedUrls) next[url] = false;
        return next;
      });

      await onImported();
    } catch {
      setPublishError("Network error while publishing imported reviews.");
    } finally {
      setPublishing(false);
    }
  };

  return (
    <section
      id="critic-import"
      className="scroll-mt-24 rounded-2xl border border-purple-400/35 bg-gradient-to-br from-[#131426] via-[#10131d] to-[#0d1019] p-5 sm:p-6 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-purple-400/35 bg-purple-500/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-purple-200">
            <Rss className="h-3 w-3" />
            Approved Critic Tool · Beta
          </div>
          <h2 className="text-lg sm:text-xl font-black text-white flex items-center gap-2">
            Import Reviews from Your Website
          </h2>
          <p className="text-xs text-zinc-400 max-w-2xl leading-relaxed">
            Automatically pull your published Movie &amp; TV Series reviews from your WordPress site, personal author feed, or verified Letterboxd RSS.
            Your ratings convert cleanly onto theCineMontage&apos;s <strong className="text-zinc-200">0–5 stepped watch scale</strong>,
            we show a <strong className="text-zinc-200">2–3 line excerpt</strong>, and every review includes a direct clickable link sending readers to <strong className="text-purple-200">{outletLabel}</strong>.
            <span className="block mt-1 text-zinc-500">
              Have a full archive on Letterboxd, IMDb, or Rotten Tomatoes? Use the <a href="#import-ratings" className="text-yellow-300 hover:underline font-semibold">CSV / Excel / Letterboxd .zip Importer</a> right below.
            </span>
          </p>
        </div>
      </div>

      {/* Scan Form */}
      <form
        onSubmit={handleScan}
        className="rounded-xl border border-white/10 bg-[#08090d]/90 p-4 space-y-3"
      >
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
              Verified Website, Reviews Category, or Author Feed URL
            </label>
            <div className="relative">
              <Globe className="h-4 w-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                required
                value={siteUrl}
                onChange={(e) => setSiteUrl(e.target.value)}
                placeholder="e.g. https://yoursite.com or https://outlet.com/author/your-name/"
                className="w-full rounded-xl border border-white/15 bg-[#0e111b] pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-purple-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="sm:w-44">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
              Archive Batch
            </label>
            <select
              value={`${offset}:${maxPosts}`}
              onChange={(e) => {
                const [nextOff, nextMax] = e.target.value.split(":").map(Number);
                setOffset(nextOff || 0);
                setMaxPosts(nextMax || 100);
              }}
              className="w-full rounded-xl border border-white/15 bg-[#0e111b] px-3 py-2.5 text-sm font-semibold text-white focus:border-purple-400 focus:outline-none"
            >
              <option value="0:100">Latest 1–100</option>
              <option value="100:100">Older 101–200</option>
              <option value="200:100">Older 201–300</option>
              <option value="0:300">Latest 1–300 (WP)</option>
              <option value="300:300">Older 301–600</option>
              <option value="600:300">Older 601–900</option>
              <option value="900:300">Older 901–1200</option>
              {![
                "0:100",
                "100:100",
                "200:100",
                "0:300",
                "300:300",
                "600:300",
                "900:300",
              ].includes(`${offset}:${maxPosts}`) && (
                <option value={`${offset}:${maxPosts}`}>
                  Older {offset + 1}–{offset + maxPosts}
                </option>
              )}
            </select>
          </div>

          <div className="sm:self-end">
            <button
              type="submit"
              disabled={scanning || !siteUrl.trim()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-purple-500 px-5 py-2.5 text-sm font-black text-white hover:bg-purple-400 disabled:opacity-55 transition cursor-pointer"
            >
              {scanning ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Scanning…
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Scan Reviews
                </>
              )}
            </button>
          </div>
        </div>

        <p className="text-[11px] text-zinc-500">
          Nothing is published when you click Scan — you&apos;ll preview and approve every matched title, converted score, and excerpt first.
        </p>

        {resolvedScopes.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/12 px-2.5 py-0.5 font-bold text-emerald-300">
              <ShieldCheck className="h-3 w-3" />
              Verified Source Lock
            </span>
            {resolvedScopes.map((scope) => (
              <button
                key={`${scope.kind}:${scope.label}`}
                type="button"
                onClick={() => setSiteUrl(scope.suggestedUrl)}
                className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 font-semibold text-zinc-200 hover:border-purple-400/50 hover:text-purple-200 transition cursor-pointer"
                title={
                  scope.kind === "AUTHOR_PATH"
                    ? "Verified personal author page feed"
                    : "Verified publication domain"
                }
              >
                {scope.label}
                {scope.kind === "AUTHOR_PATH" ? " (Author Feed)" : ""}
              </button>
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-[11px] text-amber-200">
            No personal website or freelancer author page (<code>outlet.com/author/your-name/</code>) is verified on your Approved Critic profile yet. Reply to your welcome email with your site or author page URL so we can verify it — or post reviews directly on any title page with a direct link to your article/video.
          </div>
        )}

        {/* Clear Import Rules for Critics */}
        <div className="rounded-lg border border-white/8 bg-white/[0.02] px-3.5 py-2.5 text-[11px] text-zinc-400 space-y-1">
          <p className="font-bold text-zinc-200">Import Rules:</p>
          <p>
            1. <strong className="text-zinc-200">Verified Sources Only:</strong> Scan your own approved site, a dedicated scored section (e.g. <code>yoursite.com/quick-cuts-page/</code> or <code>/category/reviews/</code>), Substack, personal author page (<code>outlet.com/author/your-name/</code>), or verified Letterboxd RSS.
          </p>
          <p>
            2. <strong className="text-zinc-200">Two-Step Preview &amp; Publish:</strong> Clicking <strong>Scan Reviews</strong> only previews matches — nothing appears on your profile until you confirm your scores and click <strong>Import Selected</strong> at the bottom.
          </p>
          <p>
            3. <strong className="text-zinc-200">Catalog Sync:</strong> Titles already on theCineMontage publish immediately; missing movies/TV shows can be queued and will attach your review automatically once added.
          </p>
        </div>
      </form>

      {scanError && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
          <span>{scanError}</span>
        </div>
      )}

      {publishSummary && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3.5 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
          <div className="space-y-0.5">
            <p className="font-bold text-emerald-100">
              Import complete!
              {publishSummary.importedCount > 0
                ? ` ${publishSummary.importedCount} new critic review${publishSummary.importedCount === 1 ? "" : "s"} published.`
                : ""}
              {publishSummary.updatedCount > 0
                ? ` ${publishSummary.updatedCount} existing review${publishSummary.updatedCount === 1 ? "" : "s"} updated.`
                : ""}
              {publishSummary.queuedCount > 0
                ? ` ${publishSummary.queuedCount} unmatched title${publishSummary.queuedCount === 1 ? "" : "s"} saved to the Catalog Queue.`
                : ""}
            </p>
            <p className="text-emerald-200/80">
              Your Approved Critics scores and outbound publication links are live immediately.
            </p>
          </div>
        </div>
      )}

      {/* Preview Table */}
      {scanResult && (
        <div className="space-y-4 pt-1">
          {/* Step 2 of 2: Preview-Only Reminder Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-yellow-400/35 bg-yellow-400/10 px-4 py-3 text-xs">
            <div className="space-y-0.5 text-yellow-100">
              <p className="font-extrabold">
                Step 2 of 2 · Preview Ready — Nothing Is Published Yet
              </p>
              <p className="text-yellow-100/80">
                Review your matched scores below, then check the consent box and click{" "}
                <strong className="text-white">Import Selected</strong> at the bottom to publish them to your profile.
              </p>
            </div>
            <a
              href="#critic-import-publish-footer"
              className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg bg-yellow-400 px-3 py-1.5 text-xs font-black text-black hover:bg-yellow-300 transition"
            >
              Jump to Publish
              <ArrowRight className="h-3.5 w-3.5 rotate-90" />
            </a>
          </div>

          {/* 0-Score Detection Guidance Banner */}
          {scanResult.matched.length > 0 &&
            scanResult.matched.every((m) => m.convertedScore === null) && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-100 leading-relaxed">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-300" />
                <div>
                  <p className="font-extrabold text-amber-200">
                    No star or numeric scores were detected in these posts
                  </p>
                  <p className="text-amber-100/85 mt-0.5">
                    Pick a <strong>0–5 score</strong> from the dropdown next to each movie you want to include, then scroll down and click <strong>Import Selected</strong>. Have a separate scored page on your site (e.g. <code>/quick-cuts-page/</code>) or a Letterboxd archive? Paste that specific page URL above or use the{" "}
                    <a href="#import-ratings" className="font-bold text-yellow-300 underline">
                      CSV / Letterboxd Importer
                    </a>{" "}
                    right below.
                  </p>
                </div>
              </div>
            )}

          {/* Summary Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-zinc-300">
              <span>
                Scanned{" "}
                <strong className="text-white">
                  {scanResult.rangeStart}–{scanResult.rangeEnd}
                </strong>
                {scanResult.totalAvailableOnSite
                  ? ` of ${scanResult.totalAvailableOnSite} total`
                  : ""}{" "}
                from{" "}
                <strong className="text-purple-200">{scanResult.categoriesUsed.join(", ")}</strong>
              </span>
              <span className="text-emerald-300 font-bold">
                {scanResult.matched.length} matched in catalog
              </span>
              <span className="text-zinc-400">
                {scanResult.unmatched.length} not in catalog yet
              </span>
            </div>

            {((scanResult.totalAvailableOnSite &&
              scanResult.rangeEnd < scanResult.totalAvailableOnSite) ||
              (!scanResult.totalAvailableOnSite &&
                scanResult.scannedPostsCount >= 10 &&
                !scanResult.feedSource.startsWith("Letterboxd"))) && (
              <button
                type="button"
                disabled={scanning}
                onClick={() => {
                  const nextOff = scanResult.rangeEnd;
                  const batchSize =
                    scanResult.scannedPostsCount <= 30
                      ? 30
                      : scanResult.scannedPostsCount <= 100
                        ? 100
                        : maxPosts;
                  setOffset(nextOff);
                  setMaxPosts(batchSize);
                  void runScan(nextOff, batchSize);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-purple-400/40 bg-purple-500/15 px-3 py-1 text-[11px] font-bold text-purple-200 hover:bg-purple-500/25 transition cursor-pointer disabled:opacity-50"
              >
                Scan Next Batch ({scanResult.rangeEnd + 1}+)
                <ArrowRight className="h-3 w-3" />
              </button>
            )}
          </div>

          {/* Tabs + Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-white/10 bg-[#08090d] p-1 self-start">
              <button
                type="button"
                onClick={() => setActiveTab("matched")}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                  activeTab === "matched"
                    ? "bg-purple-500 text-white"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Matched in Catalog ({scanResult.matched.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("unmatched")}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                  activeTab === "unmatched"
                    ? "bg-amber-400 text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Not in Catalog Yet ({scanResult.unmatched.length})
              </button>
            </div>

            <div className="relative sm:w-64">
              <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Filter scanned reviews…"
                className="w-full rounded-xl border border-white/10 bg-[#08090d] pl-8.5 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-purple-400 focus:outline-none"
              />
            </div>
          </div>

          {/* MATCHED TAB */}
          {activeTab === "matched" && (
            <div className="space-y-3">
              {filteredMatched.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-[#08090d] p-6 text-center text-xs text-zinc-400">
                  No matched titles found in this batch. Try increasing <strong>Scan Depth</strong> to Latest 200 or 300, or check the <strong>Not in Catalog Yet</strong> tab.
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                    <span>
                      Showing <strong className="text-white">{filteredMatched.length}</strong> matched movie &amp; TV reviews
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => selectAllReadyMatched(true)}
                        className="font-bold text-purple-300 hover:text-purple-200 transition cursor-pointer"
                      >
                        Select all rated
                      </button>
                      <button
                        type="button"
                        onClick={() => selectAllReadyMatched(false)}
                        className="font-semibold text-zinc-400 hover:text-white transition cursor-pointer"
                      >
                        Deselect all
                      </button>
                    </div>
                  </div>

                  <div className="max-h-[480px] overflow-y-auto space-y-2.5 pr-1">
                    {filteredMatched.map((m) => {
                      const key = rowKey(m);
                      const edit = matchedEdits[key] ?? {
                        selected: false,
                        score: "",
                        excerpt: m.excerpt,
                      };
                      const numericScore = edit.score !== "" ? Number(edit.score) : null;
                      const verdict =
                        numericScore !== null
                          ? getVerdict(numericScore, m.matchedType)
                          : null;

                      return (
                        <div
                          key={key}
                          className={`rounded-xl border p-3.5 transition ${
                            edit.selected
                              ? "border-purple-400/50 bg-purple-500/[0.07]"
                              : "border-white/10 bg-[#08090d]"
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            {/* Checkbox */}
                            <button
                              type="button"
                              onClick={() =>
                                setMatchedEdits((prev) => ({
                                  ...prev,
                                  [key]: { ...edit, selected: !edit.selected },
                                }))
                              }
                              className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition cursor-pointer ${
                                edit.selected
                                  ? "border-purple-400 bg-purple-500 text-white"
                                  : "border-white/25 bg-white/5 text-transparent hover:border-purple-400"
                              }`}
                              aria-label={`Select ${m.matchedTitle}`}
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>

                            {/* Matched Poster */}
                            <Link
                              href={`/title/${m.titleSlug}`}
                              target="_blank"
                              className="shrink-0"
                            >
                              <img
                                src={m.matchedPosterUrl}
                                alt={m.matchedTitle}
                                className="h-18 w-12 rounded-lg object-cover border border-white/10"
                              />
                            </Link>

                            {/* Details + Editable Score + Excerpt */}
                            <div className="min-w-0 flex-1 space-y-2">
                              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <Link
                                      href={`/title/${m.titleSlug}`}
                                      target="_blank"
                                      className="text-sm font-extrabold text-white hover:text-yellow-300 transition truncate"
                                    >
                                      {m.matchedTitle} ({m.matchedReleaseYear})
                                    </Link>
                                    {m.effectiveSeasonNumber > 0 && (
                                      <span className="rounded-full border border-yellow-400/35 bg-yellow-400/15 px-2 py-0.5 text-[10px] font-extrabold text-yellow-200">
                                        Season {m.effectiveSeasonNumber}
                                      </span>
                                    )}
                                    {m.alreadyImported && (
                                      <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                                        Already Published
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-zinc-400">
                                    <a
                                      href={m.sourceUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-purple-300 hover:text-purple-200 hover:underline truncate max-w-[340px]"
                                    >
                                      <ExternalLink className="h-3 w-3 shrink-0" />
                                      <span className="truncate">{m.rawTitle}</span>
                                    </a>
                                  </div>
                                </div>

                                {/* Original Rating -> CineMontage 0-5 Score Selector */}
                                <div className="flex items-center gap-2 shrink-0">
                                  {m.originalRating ? (
                                    <span className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-semibold text-zinc-300">
                                      {m.originalRating}
                                      <ArrowRight className="h-3 w-3 text-zinc-500" />
                                    </span>
                                  ) : (
                                    <span className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-2 py-1 text-[10px] font-bold text-amber-200">
                                      Pick score
                                    </span>
                                  )}

                                  <select
                                    value={edit.score}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setMatchedEdits((prev) => ({
                                        ...prev,
                                        [key]: {
                                          ...edit,
                                          score: val,
                                          selected: val !== "" ? true : edit.selected,
                                        },
                                      }));
                                    }}
                                    className={`rounded-lg border px-2.5 py-1 text-xs font-black tabular-nums focus:outline-none ${
                                      verdict
                                        ? `${verdict.badgeClass} bg-[#0e111b]`
                                        : "border-white/20 bg-[#0e111b] text-zinc-300"
                                    }`}
                                  >
                                    <option value="">Select 0–5…</option>
                                    {[...STEPPED_SCALE].reverse().map((s) => (
                                      <option key={s} value={String(s)} className="bg-[#0e111b] text-white">
                                        {formatScore(s)} / 5
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>

                              {/* Editable 2–3 line excerpt */}
                              <textarea
                                rows={2}
                                maxLength={360}
                                value={edit.excerpt}
                                onChange={(e) =>
                                  setMatchedEdits((prev) => ({
                                    ...prev,
                                    [key]: { ...edit, excerpt: e.target.value },
                                  }))
                                }
                                placeholder="Short 2–3 line review excerpt…"
                                className="w-full rounded-lg border border-white/10 bg-[#0e111b] px-3 py-2 text-xs text-zinc-200 placeholder-zinc-500 leading-relaxed focus:border-purple-400 focus:outline-none resize-none"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* UNMATCHED TAB */}
          {activeTab === "unmatched" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                <p>
                  These reviews aren&apos;t in theCineMontage&apos;s catalog yet. Select any real movies or TV shows below to save them to our{" "}
                  <strong className="text-zinc-200">Catalog Request Queue</strong> — we&apos;ll add them and attach your review automatically.
                </p>
                {filteredUnmatched.length > 0 && (
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => selectAllUnmatched(true)}
                      className="font-bold text-amber-300 hover:text-amber-200 transition cursor-pointer"
                    >
                      Select all
                    </button>
                    <button
                      type="button"
                      onClick={() => selectAllUnmatched(false)}
                      className="font-semibold text-zinc-400 hover:text-white transition cursor-pointer"
                    >
                      Deselect all
                    </button>
                  </div>
                )}
              </div>

              {filteredUnmatched.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-[#08090d] p-6 text-center text-xs text-zinc-400">
                  Every scanned review matched a title in our catalog!
                </div>
              ) : (
                <div className="max-h-[380px] overflow-y-auto space-y-2 pr-1">
                  {filteredUnmatched.map((u) => {
                    const checked = Boolean(selectedUnmatchedUrls[u.sourceUrl]);
                    return (
                      <div
                        key={u.sourceUrl}
                        className={`flex items-start gap-3 rounded-xl border p-3 transition ${
                          checked
                            ? "border-amber-400/45 bg-amber-400/[0.06]"
                            : "border-white/10 bg-[#08090d]"
                        }`}
                      >
                        <button
                          type="button"
                          disabled={u.alreadyQueued}
                          onClick={() =>
                            setSelectedUnmatchedUrls((prev) => ({
                              ...prev,
                              [u.sourceUrl]: !checked,
                            }))
                          }
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition cursor-pointer disabled:opacity-40 ${
                            checked
                              ? "border-amber-400 bg-amber-400 text-black"
                              : "border-white/25 bg-white/5 text-transparent hover:border-amber-400"
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <span className="text-xs font-extrabold text-white truncate">
                                {u.extractedTitle}
                              </span>
                              {u.inferredType && (
                                <span className="rounded bg-white/8 px-1.5 py-0.5 text-[10px] font-bold text-zinc-300">
                                  {u.inferredType === "TV_SERIES" ? "TV" : "Movie"}
                                </span>
                              )}
                              {u.alreadyQueued && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                                  <Clock className="h-2.5 w-2.5" />
                                  Queued
                                </span>
                              )}
                            </div>

                            {u.originalRating && u.convertedScore !== null && (
                              <span className="text-[11px] font-bold text-zinc-300 shrink-0">
                                {u.originalRating} → {formatScore(u.convertedScore)}/5
                              </span>
                            )}
                          </div>

                          <p className="text-[11px] text-zinc-400 line-clamp-2">
                            {u.excerpt}
                          </p>
                          <a
                            href={u.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-purple-300 hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" />
                            View source article
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Consent & Publish Footer */}
          <div
            id="critic-import-publish-footer"
            className="scroll-mt-24 rounded-xl border border-purple-400/25 bg-[#08090d] p-4 space-y-3.5"
          >
            <label className="flex items-start gap-2.5 text-xs text-zinc-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-white/25 bg-white/10 accent-purple-500 cursor-pointer"
              />
              <span className="leading-relaxed">
                I confirm I am authorized to import these reviews for{" "}
                <strong className="text-white">{outletLabel}</strong>. I understand scores are mapped onto{" "}
                <strong className="text-white">theCineMontage&apos;s 0–5 stepped watch scale</strong>, only a short{" "}
                <strong className="text-white">2–3 line excerpt + direct link to my website</strong> will be displayed, and I can edit or delete any review anytime.
              </span>
            </label>

            {publishError && (
              <p className="text-xs text-rose-400">{publishError}</p>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="text-xs text-zinc-400">
                Ready to publish:{" "}
                <strong className="text-purple-200">
                  {selectedPublishItems.length} review{selectedPublishItems.length === 1 ? "" : "s"}
                </strong>
                {selectedQueueItems.length > 0 && (
                  <>
                    {" · "}Queue for catalog:{" "}
                    <strong className="text-amber-200">
                      {selectedQueueItems.length} title{selectedQueueItems.length === 1 ? "" : "s"}
                    </strong>
                  </>
                )}
              </div>

              <button
                type="button"
                disabled={
                  publishing ||
                  !consentAccepted ||
                  (selectedPublishItems.length === 0 && selectedQueueItems.length === 0)
                }
                onClick={handlePublish}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-yellow-400 px-5 py-2.5 text-sm font-black text-black hover:bg-yellow-300 disabled:opacity-45 transition cursor-pointer"
              >
                {publishing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Importing…
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Import Selected ({selectedPublishItems.length + selectedQueueItems.length})
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
