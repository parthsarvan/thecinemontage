"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Upload,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Lock,
  ChevronDown,
  ChevronUp,
  Sparkles,
  CheckSquare,
  Square,
  X,
} from "lucide-react";
import { STEPPED_SCALE, formatScore } from "@/lib/scoring";
import type {
  MatchedUserImportItem,
  UserImportScanResult,
} from "@/lib/userImporter";

interface UserReviewImporterProps {
  isCritic: boolean;
  onImported: () => Promise<void> | void;
}

function downloadCsvTemplate(isCritic: boolean) {
  const headers = isCritic
    ? "Title,Year,Type,Score,Review,ReviewUrl"
    : "Title,Year,Type,Score,Review";
  const rows = isCritic
    ? [
        '"Oppenheimer",2023,Movie,5,"A towering, haunting achievement that demands the biggest screen possible.",https://yoursite.com/oppenheimer-review',
        '"Andor",2022,TV Series,4.5,"Sharp, patient prestige television with real stakes.",https://yoursite.com/andor-review',
      ]
    : [
        '"Oppenheimer",2023,Movie,5,"A towering achievement that demands the biggest screen possible."',
        '"Andor",2022,TV Series,4.5,"Sharp, patient prestige television with real stakes."',
      ];
  const csv = [headers, ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "thecinemontage-import-template.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function UserReviewImporter({
  isCritic,
  onImported,
}: UserReviewImporterProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<UserImportScanResult | null>(null);

  // Per-row interactive state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [scoreOverrides, setScoreOverrides] = useState<Record<string, number>>({});
  const [overwriteExisting, setOverwriteExisting] = useState(false);
  const [confirmedScale, setConfirmedScale] = useState(false);
  const [showUnmatched, setShowUnmatched] = useState(false);

  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishSummary, setPublishSummary] = useState<{
    importedCount: number;
    updatedCount: number;
    skippedCount: number;
    queuedPendingCount?: number;
  } | null>(null);

  const handleFile = async (file: File) => {
    setScanError(null);
    setPublishError(null);
    setPublishSummary(null);
    setScanResult(null);
    setConfirmedScale(false);
    setSelectedFileName(file.name);
    setScanning(true);

    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/account/user-import/scan", {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        setScanError(data.error || "Could not scan the uploaded file.");
        return;
      }

      const result = data.result as UserImportScanResult;
      setScanResult(result);

      // Auto-select all eligible new matches (skip locked upcoming and already reviewed by default)
      const initialSelected = new Set<string>();
      const initialScores: Record<string, number> = {};
      for (const item of result.matched) {
        initialScores[item.titleId] = item.convertedScore;
        if (!item.lockedUpcoming && !item.alreadyReviewed) {
          initialSelected.add(item.titleId);
        }
      }
      setSelectedIds(initialSelected);
      setScoreOverrides(initialScores);
    } catch {
      setScanError("Network error while reading your file. Please try again.");
    } finally {
      setScanning(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) void handleFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const selectableItems = useMemo(() => {
    if (!scanResult) return [] as MatchedUserImportItem[];
    return scanResult.matched.filter(
      (m) => !m.lockedUpcoming && (!m.alreadyReviewed || overwriteExisting)
    );
  }, [scanResult, overwriteExisting]);

  const activeSelectedItems = useMemo(() => {
    return selectableItems.filter((m) => selectedIds.has(m.titleId));
  }, [selectableItems, selectedIds]);

  const toggleItem = (titleId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(titleId)) next.delete(titleId);
      else next.add(titleId);
      return next;
    });
  };

  const toggleAllSelectable = () => {
    if (activeSelectedItems.length === selectableItems.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(selectableItems.map((m) => m.titleId)));
    }
  };

  const handlePublish = async () => {
    if (activeSelectedItems.length === 0 || !confirmedScale) return;
    setPublishing(true);
    setPublishError(null);
    setPublishSummary(null);

    try {
      const payload = {
        confirmedScale,
        overwriteExisting,
        items: activeSelectedItems.map((m) => ({
          titleId: m.titleId,
          score: scoreOverrides[m.titleId] ?? m.convertedScore,
          comment: m.comment,
          externalReviewUrl: isCritic ? m.externalReviewUrl : null,
          publishedAt: m.publishedAt,
        })),
        ...(isCritic && scanResult?.unmatchedForCriticQueue?.length
          ? { unmatchedToQueue: scanResult.unmatchedForCriticQueue }
          : {}),
      };

      const res = await fetch("/api/account/user-import/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setPublishError(data.error || "Could not publish selected reviews.");
        return;
      }

      setPublishSummary(data.summary);
      setScanResult(null);
      setSelectedFileName(null);
      await onImported();
    } catch {
      setPublishError("Network error while publishing reviews.");
    } finally {
      setPublishing(false);
    }
  };

  const resetScanner = () => {
    setScanResult(null);
    setScanError(null);
    setPublishError(null);
    setSelectedFileName(null);
    setConfirmedScale(false);
  };

  return (
    <section
      id="import-ratings"
      className="rounded-2xl border border-white/10 bg-[#10131d] p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
              <FileSpreadsheet className="h-4.5 w-4.5 text-yellow-400" />
              Import Your Ratings &amp; Reviews
            </h2>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                isCritic
                  ? "border-purple-400/35 bg-purple-500/15 text-purple-200"
                  : "border-indigo-400/35 bg-indigo-500/15 text-indigo-200"
              }`}
            >
              {isCritic ? "Publishes to Approved Critics" : "Publishes to The Room"}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl">
            Bring over your existing movie &amp; TV ratings in seconds from{" "}
            <strong className="text-zinc-200">Letterboxd</strong>,{" "}
            <strong className="text-zinc-200">IMDb</strong>, or any{" "}
            <strong className="text-zinc-200">Rotten Tomatoes / Excel / CSV</strong>{" "}
            sheet. All scores map automatically onto theCineMontage&apos;s 0–5
            stepped scale and let you preview before saving.
          </p>
        </div>

        <button
          type="button"
          onClick={() => downloadCsvTemplate(isCritic)}
          className="shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-bold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-300 transition cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          Download CSV Template
        </button>
      </div>

      {/* Quick 3-platform instructions */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
        <div className="rounded-xl border border-white/10 bg-[#08090d] p-3 space-y-1">
          <p className="font-extrabold text-emerald-300">Letterboxd</p>
          <p className="text-zinc-400 leading-relaxed">
            Settings → Data → <strong>Export Your Data</strong>. Drop the whole{" "}
            <code className="text-zinc-200">.zip</code> (or{" "}
            <code className="text-zinc-200">reviews.csv</code> /{" "}
            <code className="text-zinc-200">ratings.csv</code>).
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#08090d] p-3 space-y-1">
          <p className="font-extrabold text-yellow-300">IMDb</p>
          <p className="text-zinc-400 leading-relaxed">
            Your Ratings → <strong>•••</strong> → <strong>Export</strong>. Upload{" "}
            <code className="text-zinc-200">ratings.csv</code> — matched by exact
            IMDb ID and auto-converted from 1–10.
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#08090d] p-3 space-y-1">
          <p className="font-extrabold text-purple-300">
            Rotten Tomatoes / Excel
          </p>
          <p className="text-zinc-400 leading-relaxed">
            Download our CSV template or upload any{" "}
            <code className="text-zinc-200">.xlsx</code> /{" "}
            <code className="text-zinc-200">.csv</code> with Title, Year &amp;
            Score (0–5, 1–10, %, or A–F).
          </p>
        </div>
      </div>

      {/* File Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => !scanning && fileInputRef.current?.click()}
        className={`rounded-2xl border-2 border-dashed p-6 text-center transition cursor-pointer ${
          dragging
            ? "border-yellow-400 bg-yellow-400/10"
            : "border-white/15 bg-[#08090d] hover:border-yellow-400/45 hover:bg-white/[0.02]"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.xlsx,.zip"
          onChange={handleInputChange}
          className="hidden"
        />
        {scanning ? (
          <div className="flex flex-col items-center gap-2 py-2">
            <Loader2 className="h-7 w-7 animate-spin text-yellow-400" />
            <p className="text-sm font-bold text-white">
              Matching {selectedFileName ?? "your file"} against theCineMontage
              catalog…
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-yellow-400/30 bg-yellow-400/10 text-yellow-300">
              <Upload className="h-5 w-5" />
            </div>
            <p className="text-sm font-bold text-white">
              Drop your <span className="text-yellow-300">.zip</span>,{" "}
              <span className="text-yellow-300">.csv</span>, or{" "}
              <span className="text-yellow-300">.xlsx</span> file here — or click
              to browse
            </p>
            <p className="text-[11px] text-zinc-500">
              Max 5 MB · Up to 1,500 rows scanned · Preview &amp; edit every score
              before publishing
            </p>
          </div>
        )}
      </div>

      {scanError && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
          <span>{scanError}</span>
        </div>
      )}

      {publishSummary && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3.5 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
          <div>
            <p className="font-extrabold text-emerald-100">
              Import complete!
            </p>
            <p className="mt-0.5 text-emerald-200/90">
              Published <strong>{publishSummary.importedCount}</strong> new{" "}
              {publishSummary.importedCount === 1 ? "review" : "reviews"}
              {publishSummary.updatedCount > 0
                ? ` and updated ${publishSummary.updatedCount} existing`
                : ""}
              {publishSummary.skippedCount > 0
                ? ` (${publishSummary.skippedCount} skipped)`
                : ""}
              {publishSummary.queuedPendingCount && publishSummary.queuedPendingCount > 0
                ? ` · Also queued ${publishSummary.queuedPendingCount} titles not yet in our catalog so your reviews auto-attach once we add them!`
                : ""}
              . Your profile and title scores have been refreshed!
            </p>
          </div>
        </div>
      )}

      {/* Interactive Preview Panel */}
      {scanResult && (
        <div className="rounded-2xl border border-white/10 bg-[#08090d] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-yellow-400/35 bg-yellow-400/10 px-2.5 py-0.5 text-[11px] font-bold text-yellow-300">
                  <Sparkles className="h-3 w-3" />
                  {scanResult.sourceLabel}
                </span>
                <span className="text-xs text-zinc-400">
                  Parsed <strong className="text-white">{scanResult.totalRowsParsed}</strong>{" "}
                  rated entries
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-300">
                <span className="text-emerald-300 font-bold">
                  {scanResult.matched.length} matched in catalog
                </span>
                {scanResult.unmatchedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowUnmatched((v) => !v)}
                    className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-200 underline underline-offset-2 cursor-pointer"
                  >
                    {scanResult.unmatchedCount} not in catalog yet
                    {showUnmatched ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </button>
                )}
                {scanResult.lockedUpcomingCount > 0 && (
                  <span className="text-amber-300 inline-flex items-center gap-1">
                    <Lock className="h-3 w-3" />
                    {scanResult.lockedUpcomingCount} unreleased (locked until
                    release date)
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={resetScanner}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs font-semibold text-zinc-400 hover:text-white hover:bg-white/5 transition cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              Clear
            </button>
          </div>

          {showUnmatched && scanResult.unmatchedSample.length > 0 && (
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 text-[11px] text-zinc-400 space-y-1">
              <p className="font-bold text-zinc-300">
                Sample skipped titles not yet in our catalog (first{" "}
                {scanResult.unmatchedSample.length} of {scanResult.unmatchedCount}):
              </p>
              <p className="leading-relaxed">
                {scanResult.unmatchedSample
                  .map((u) => (u.year ? `${u.title} (${u.year})` : u.title))
                  .join(" · ")}
              </p>
            </div>
          )}

          {scanResult.matched.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-6 text-center text-xs text-zinc-400">
              None of the rated rows in this file matched titles currently in our
              catalog.
            </div>
          ) : (
            <>
              {/* Batch Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/10">
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <button
                    type="button"
                    onClick={toggleAllSelectable}
                    className="inline-flex items-center gap-1.5 font-bold text-yellow-300 hover:text-yellow-200 cursor-pointer"
                  >
                    {activeSelectedItems.length === selectableItems.length &&
                    selectableItems.length > 0 ? (
                      <CheckSquare className="h-4 w-4" />
                    ) : (
                      <Square className="h-4 w-4" />
                    )}
                    {activeSelectedItems.length === selectableItems.length &&
                    selectableItems.length > 0
                      ? "Deselect All"
                      : `Select All (${selectableItems.length})`}
                  </button>

                  {scanResult.matched.some((m) => m.alreadyReviewed) && (
                    <label className="inline-flex items-center gap-2 text-zinc-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={overwriteExisting}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setOverwriteExisting(checked);
                          if (checked) {
                            setSelectedIds((prev) => {
                              const next = new Set(prev);
                              for (const m of scanResult.matched) {
                                if (!m.lockedUpcoming && m.alreadyReviewed) {
                                  next.add(m.titleId);
                                }
                              }
                              return next;
                            });
                          }
                        }}
                        className="rounded border-white/20 bg-black text-yellow-400"
                      />
                      Update already-reviewed titles
                    </label>
                  )}
                </div>

                <span className="text-xs font-bold text-zinc-300">
                  {activeSelectedItems.length} selected to import
                </span>
              </div>

              {/* Scrollable Matched Rows */}
              <div className="max-h-96 overflow-y-auto space-y-2 pr-1">
                {scanResult.matched.map((item) => {
                  const disabled =
                    item.lockedUpcoming ||
                    (item.alreadyReviewed && !overwriteExisting);
                  const checked = !disabled && selectedIds.has(item.titleId);
                  const currentScore =
                    scoreOverrides[item.titleId] ?? item.convertedScore;

                  return (
                    <div
                      key={item.titleId}
                      className={`flex items-start gap-3 rounded-xl border p-2.5 transition ${
                        disabled
                          ? "border-white/5 bg-white/[0.01] opacity-55"
                          : checked
                            ? "border-yellow-400/35 bg-yellow-400/[0.04]"
                            : "border-white/10 bg-[#10131d]"
                      }`}
                    >
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => toggleItem(item.titleId)}
                        className="mt-1 shrink-0 text-yellow-400 disabled:text-zinc-600 cursor-pointer disabled:cursor-not-allowed"
                        aria-label={`Select ${item.matchedTitle}`}
                      >
                        {checked ? (
                          <CheckSquare className="h-4 w-4" />
                        ) : (
                          <Square className="h-4 w-4" />
                        )}
                      </button>

                      <img
                        src={item.matchedPosterUrl}
                        alt={item.matchedTitle}
                        className="h-14 w-9.5 shrink-0 rounded-md object-cover border border-white/10"
                      />

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/title/${item.titleSlug}`}
                            target="_blank"
                            className="text-xs sm:text-sm font-bold text-white hover:text-yellow-300 truncate"
                          >
                            {item.matchedTitle}
                          </Link>
                          <span className="text-[11px] text-zinc-500">
                            {item.matchedType === "TV_SERIES" ? "TV" : "Movie"} ·{" "}
                            {item.matchedReleaseYear}
                          </span>
                          {item.alreadyReviewed && (
                            <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-bold text-zinc-300">
                              Already rated {formatScore(item.existingScore ?? 0)}/5
                            </span>
                          )}
                          {item.lockedUpcoming && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                              <Lock className="h-2.5 w-2.5" />
                              Releases later
                            </span>
                          )}
                        </div>

                        {item.comment && (
                          <p className="text-[11px] text-zinc-400 line-clamp-2">
                            “{item.comment}”
                          </p>
                        )}
                      </div>

                      <div className="shrink-0 flex flex-col items-end gap-1">
                        <span className="text-[10px] text-zinc-500">
                          From {item.originalRating}
                        </span>
                        <select
                          disabled={disabled}
                          value={String(currentScore)}
                          onChange={(e) =>
                            setScoreOverrides((prev) => ({
                              ...prev,
                              [item.titleId]: Number(e.target.value),
                            }))
                          }
                          className="rounded-lg border border-white/15 bg-[#08090d] px-2 py-1 text-xs font-extrabold text-yellow-300 focus:border-yellow-400 focus:outline-none disabled:opacity-50"
                        >
                          {STEPPED_SCALE.map((s) => (
                            <option key={s} value={String(s)}>
                              {formatScore(s)} / 5
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Confirmation + Publish Action */}
              <div className="pt-3 border-t border-white/10 space-y-3">
                <label className="flex items-start gap-2.5 text-xs text-zinc-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={confirmedScale}
                    onChange={(e) => setConfirmedScale(e.target.checked)}
                    className="mt-0.5 rounded border-white/20 bg-black text-yellow-400"
                  />
                  <span>
                    I understand my scores have been mapped to theCineMontage&apos;s
                    0–5 stepped scale and I&apos;m ready to publish{" "}
                    <strong className="text-white">
                      {activeSelectedItems.length}
                    </strong>{" "}
                    selected{" "}
                    {activeSelectedItems.length === 1 ? "entry" : "entries"} to{" "}
                    <strong className="text-white">
                      {isCritic ? "Approved Critics" : "The Room"}
                    </strong>
                    .
                  </span>
                </label>

                {publishError && (
                  <p className="text-xs text-rose-400 flex items-center gap-1.5">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    {publishError}
                  </p>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={
                      publishing ||
                      !confirmedScale ||
                      activeSelectedItems.length === 0
                    }
                    onClick={handlePublish}
                    className="inline-flex items-center gap-2 rounded-xl bg-yellow-400 px-5 py-2.5 text-xs sm:text-sm font-black text-black hover:bg-yellow-300 disabled:opacity-50 transition cursor-pointer"
                  >
                    {publishing && <Loader2 className="h-4 w-4 animate-spin" />}
                    Import {activeSelectedItems.length} Selected{" "}
                    {activeSelectedItems.length === 1 ? "Review" : "Reviews"}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
