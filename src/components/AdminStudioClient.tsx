"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Sparkles,
  Plus,
  Pencil,
  Trash2,
  ExternalLink,
  Upload,
  Lock,
  CheckCircle2,
  Loader2,
  Calculator,
  UserCheck,
  RotateCcw,
  Search,
  DownloadCloud,
  Wand2,
  Clock,
  Rss,
  Play,
  RefreshCw,
  Maximize2,
  X,
  BarChart3,
  Film,
  Star,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useAuth } from "./AuthProvider";
import { SteppedScorePicker } from "./SteppedScorePicker";
import { AdminCriticsPanel, type AdminCriticsSummary } from "./AdminCriticsPanel";
import type {
  AdminSeasonGuideDTO,
  AdminTitleDTO,
  CastDetailDTO,
  WatchProviderDTO,
} from "@/lib/serializers";
import {
  PLATFORM_CONFIGS,
  STEPPED_SCALE,
  computeFoundersCutFromPlatforms,
  formatScore,
  getVerdict,
  type GeneratedScoreResult,
  type MediaType,
  type PlatformScoresInput,
} from "@/lib/scoring";

interface FormState {
  id: string | null;
  tmdbId: number | null;
  imdbId: string | null;
  title: string;
  type: MediaType;
  releaseYear: string;
  releaseDate: string;
  runtime: string;
  status: string;
  language: string;
  tagline: string;
  certification: string;
  directorOrCreator: string;
  networkOrStudio: string;
  digitalReleaseDate: string;
  seasons: AdminSeasonGuideDTO[];
  budget: string;
  revenue: string;
  genres: string;
  castMembers: string;
  castDetails: CastDetailDTO[];
  intro: string;
  posterUrl: string;
  backdropUrl: string;
  trailerKey: string;
  watchProviders: WatchProviderDTO[];
  isFeatured: boolean;
  isUpcoming: boolean;
  isPersonalReview: boolean;
  foundersCutScore: number | null;
  foundersCutReview: string;
  imdbScore: string;
  rottenTomatoesScore: string;
  metacriticScore: string;
  ignScore: string;
  indianExpressScore: string;
  toiScore: string;
  letterboxdScore: string;
  justWatchScore: string;
  traktScore: string;
  bollywoodHungamaScore: string;
  moctaleScore: string;
}

interface SyncScheduleSlot {
  industry: "REFRESH" | "UPCOMING" | "HOLLYWOOD" | "BOLLYWOOD" | "OTHERS";
  timeET: string;
  label: string;
  languages: string;
}

interface SyncRunItem {
  id: string;
  industry: string;
  trigger: string;
  status: string;
  importedCount: number;
  refreshedCount: number;
  rssMatchedCount: number;
  skippedCount: number;
  summary: string | null;
  errorMessage: string | null;
  createdAt: string;
}

interface RssRadarItem {
  id: string;
  source: "IGN" | "INDIAN_EXPRESS" | "BOLLYWOOD_HUNGAMA";
  sourceLabel: string;
  headline: string;
  cleanTitle: string;
  suggestedType: MediaType;
  link: string;
  publishedAt: string | null;
  excerpt: string;
  extractedScore: number | null;
  extractedMax: number | null;
  inCatalogId: string | null;
  inCatalogSlug: string | null;
}

interface TmdbSearchHit {
  tmdbId: number;
  title: string;
  type: MediaType;
  releaseYear: number | null;
  posterUrl: string | null;
  overview: string;
  voteAverage: number;
  language: string;
}

interface BatchImportResult {
  mode: string;
  industry?: string;
  imported: number;
  skippedExisting: number;
  skippedNoImdb: number;
  skippedNoRatings: number;
  countBoth: number;
  countImdbOnly: number;
  countRtOnly: number;
  countTmdbFallback?: number;
  importedTitles: Array<{ title: string; year: number; score: number }>;
}

const EMPTY_FORM: FormState = {
  id: null,
  tmdbId: null,
  imdbId: null,
  title: "",
  type: "MOVIE",
  releaseYear: String(new Date().getFullYear()),
  releaseDate: "",
  runtime: "",
  status: "Released",
  language: "English",
  tagline: "",
  certification: "",
  directorOrCreator: "",
  networkOrStudio: "",
  digitalReleaseDate: "",
  seasons: [],
  budget: "",
  revenue: "",
  genres: "",
  castMembers: "",
  castDetails: [],
  intro: "",
  posterUrl: "",
  backdropUrl: "",
  trailerKey: "",
  watchProviders: [],
  isFeatured: false,
  isUpcoming: false,
  isPersonalReview: false,
  foundersCutScore: null,
  foundersCutReview: "",
  imdbScore: "",
  rottenTomatoesScore: "",
  metacriticScore: "",
  ignScore: "",
  indianExpressScore: "",
  toiScore: "",
  letterboxdScore: "",
  justWatchScore: "",
  traktScore: "",
  bollywoodHungamaScore: "",
  moctaleScore: "",
};

function formToPlatformInputs(form: FormState): PlatformScoresInput {
  const toNum = (s: string) => {
    if (!s.trim()) return null;
    const n = Number(s);
    return Number.isNaN(n) ? null : n;
  };
  return {
    imdbScore: toNum(form.imdbScore),
    rottenTomatoesScore: toNum(form.rottenTomatoesScore),
    metacriticScore: toNum(form.metacriticScore),
    ignScore: toNum(form.ignScore),
    indianExpressScore: toNum(form.indianExpressScore),
    toiScore: toNum(form.toiScore),
    letterboxdScore: toNum(form.letterboxdScore),
    justWatchScore: toNum(form.justWatchScore),
    traktScore: toNum(form.traktScore),
    bollywoodHungamaScore: toNum(form.bollywoodHungamaScore),
    moctaleScore: toNum(form.moctaleScore),
  };
}

export function AdminStudioClient() {
  const { user, loading: authLoading, openAuthModal } = useAuth();
  const [activeTab, setActiveTab] = useState<"catalog" | "critics" | "sync">("catalog");
  const [catalogPage, setCatalogPage] = useState(1);
  const [criticsSummary, setCriticsSummary] = useState<AdminCriticsSummary>({
    pendingApps: 0,
    pendingLinks: 0,
    pendingQueue: 0,
    activeKeys: 0,
  });
  const [titles, setTitles] = useState<AdminTitleDTO[]>([]);
  const [loadingTitles, setLoadingTitles] = useState(true);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [generatedPreview, setGeneratedPreview] =
    useState<GeneratedScoreResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [showReviewEditorModal, setShowReviewEditorModal] = useState(false);
  const [generatingReview, setGeneratingReview] = useState(false);
  const [reviewGenNote, setReviewGenNote] = useState<string | null>(null);
  const [generatingSeasons, setGeneratingSeasons] = useState(false);
  const [seasonGenNote, setSeasonGenNote] = useState<string | null>(null);
  const [expandedSeasonNum, setExpandedSeasonNum] = useState<number | null>(null);
  const [uploadingField, setUploadingField] = useState<
    "posterUrl" | "backdropUrl" | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [filterText, setFilterText] = useState("");

  // TMDB Integration state
  const [apiStatus, setApiStatus] = useState<{
    tmdbConfigured: boolean;
    omdbConfigured: boolean;
  }>({ tmdbConfigured: false, omdbConfigured: false });
  const [tmdbQuery, setTmdbQuery] = useState("");
  const [tmdbResults, setTmdbResults] = useState<TmdbSearchHit[]>([]);
  const [searchingTmdb, setSearchingTmdb] = useState(false);
  const [autofillingId, setAutofillingId] = useState<number | null>(null);
  const [autofillNote, setAutofillNote] = useState<string | null>(null);

  // Batch 2020-2026 Importer state
  const [batchYearStart, setBatchYearStart] = useState("2020");
  const [batchYearEnd, setBatchYearEnd] = useState("2026");
  const [batchType, setBatchType] = useState<MediaType>("MOVIE");
  const [batchIndustry, setBatchIndustry] = useState("ALL");
  const [batchLimit, setBatchLimit] = useState("20");
  const [importingBatch, setImportingBatch] = useState(false);
  const [batchResult, setBatchResult] = useState<BatchImportResult | null>(null);
  const [batchError, setBatchError] = useState<string | null>(null);

  // Daily Automated Sync & RSS Review Radar state
  const [syncSchedule, setSyncSchedule] = useState<SyncScheduleSlot[]>([]);
  const [syncRuns, setSyncRuns] = useState<SyncRunItem[]>([]);
  const [runningSyncIndustry, setRunningSyncIndustry] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [rssItems, setRssItems] = useState<RssRadarItem[]>([]);
  const [loadingRss, setLoadingRss] = useState(false);
  const [loadingRssTitleId, setLoadingRssTitleId] = useState<string | null>(null);

  const fetchTitles = useCallback(async () => {
    setLoadingTitles(true);
    try {
      const res = await fetch("/api/admin/titles", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setTitles(data.titles ?? []);
    } finally {
      setLoadingTitles(false);
    }
  }, []);

  const fetchTmdbStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/tmdb/status", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setApiStatus(data);
    } catch {
      // ignore
    }
  }, []);

  const fetchSyncStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/sync", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setSyncSchedule(data.schedule ?? []);
      setSyncRuns(data.runs ?? []);
    } catch {
      // ignore
    }
  }, []);

  const fetchRssRadar = useCallback(async () => {
    setLoadingRss(true);
    try {
      const res = await fetch("/api/admin/rss", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setRssItems(data.items ?? []);
    } catch {
      // ignore
    } finally {
      setLoadingRss(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role === "ADMIN") {
      fetchTitles();
      fetchTmdbStatus();
      fetchSyncStatus();
    } else if (!authLoading) {
      setLoadingTitles(false);
    }
  }, [user, authLoading, fetchTitles, fetchTmdbStatus, fetchSyncStatus]);

  const handleTmdbSearch = async () => {
    const q = tmdbQuery.trim();
    if (q.length < 2) return;
    setSearchingTmdb(true);
    setAutofillNote(null);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/tmdb/search?q=${encodeURIComponent(q)}&type=${form.type}`
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "TMDB search failed.");
        return;
      }
      setTmdbResults(data.results ?? []);
      if ((data.results ?? []).length === 0) {
        setAutofillNote("No matching results found on TMDB.");
      }
    } catch {
      setError("Network error contacting TMDB.");
    } finally {
      setSearchingTmdb(false);
    }
  };

  const handleTmdbAutofill = async (hit: TmdbSearchHit) => {
    setAutofillingId(hit.tmdbId);
    setError(null);
    setAutofillNote(null);
    try {
      const res = await fetch(
        `/api/admin/tmdb/details?tmdbId=${hit.tmdbId}&type=${hit.type}`
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not load details from TMDB.");
        return;
      }

      const d = data.details;
      const nextForm: FormState = {
        ...form,
        tmdbId: d.tmdbId,
        imdbId: d.imdbId,
        title: d.title,
        type: d.type,
        releaseYear: String(d.releaseYear),
        releaseDate: d.releaseDate ?? "",
        runtime: d.runtime ?? "",
        status: d.status ?? "Released",
        language: d.language,
        tagline: d.tagline ?? form.tagline,
        certification: d.certification ?? form.certification,
        directorOrCreator: d.directorOrCreator ?? form.directorOrCreator,
        networkOrStudio: d.networkOrStudio ?? form.networkOrStudio,
        digitalReleaseDate: d.digitalReleaseDate ?? form.digitalReleaseDate,
        seasons: Array.isArray(d.seasons)
          ? d.seasons.map((s: Record<string, unknown>) => ({
              seasonNumber: Number(s.seasonNumber ?? 0),
              name: String(s.name ?? `Season ${s.seasonNumber}`),
              episodeCount:
                typeof s.episodeCount === "number" ? s.episodeCount : null,
              airDate: typeof s.airDate === "string" ? s.airDate : null,
              posterUrl: typeof s.posterUrl === "string" ? s.posterUrl : null,
              overview: typeof s.overview === "string" ? s.overview : null,
              score: typeof s.score === "number" ? s.score : null,
              review: typeof s.review === "string" ? s.review : null,
              isPersonalReview: Boolean(s.isPersonalReview),
              isManualScore: Boolean(s.isManualScore),
              tmdbVoteAverage:
                typeof s.tmdbVoteAverage === "number" ? s.tmdbVoteAverage : null,
            }))
          : form.seasons,
        budget: d.budget !== null && d.budget !== undefined ? String(d.budget) : "",
        revenue: d.revenue !== null && d.revenue !== undefined ? String(d.revenue) : "",
        genres: (d.genres ?? []).join(", "),
        castMembers: (d.castMembers ?? []).join(", "),
        castDetails: d.castDetails ?? [],
        intro: d.intro,
        posterUrl: d.posterUrl ?? form.posterUrl,
        backdropUrl: d.backdropUrl ?? "",
        trailerKey: d.trailerKey ?? form.trailerKey,
        watchProviders: d.watchProviders ?? form.watchProviders,
        imdbScore: d.imdbScore !== null ? String(d.imdbScore) : form.imdbScore,
        rottenTomatoesScore:
          d.rottenTomatoesScore !== null
            ? String(d.rottenTomatoesScore)
            : form.rottenTomatoesScore,
        metacriticScore:
          d.metacriticScore !== null && d.metacriticScore !== undefined
            ? String(d.metacriticScore)
            : form.metacriticScore,
        letterboxdScore:
          d.letterboxdScore !== null && d.letterboxdScore !== undefined
            ? String(d.letterboxdScore)
            : form.letterboxdScore,
        traktScore:
          d.traktScore !== null && d.traktScore !== undefined
            ? String(d.traktScore)
            : form.traktScore,
      };

      const maybeComputed = computeFoundersCutFromPlatforms(
        formToPlatformInputs(nextForm)
      );
      if (maybeComputed) {
        nextForm.foundersCutScore = maybeComputed.snappedScore;
        setGeneratedPreview(maybeComputed);
      }

      setForm(nextForm);
      setTmdbResults([]);
      setTmdbQuery("");

      if (
        d.imdbScore !== null ||
        d.rottenTomatoesScore !== null ||
        d.metacriticScore !== null ||
        d.letterboxdScore !== null ||
        d.traktScore !== null
      ) {
        setAutofillNote(
          `Autofilled "${d.title}" from TMDB + MDBList/OMDb (IMDb: ${d.imdbScore ?? "—"}, RT: ${d.rottenTomatoesScore ?? "—"}%, Meta: ${d.metacriticScore ?? "—"}, LB: ${d.letterboxdScore ?? "—"}, Trakt: ${d.traktScore ?? "—"}%). Add any extra platforms and publish!`
        );
      } else {
        setAutofillNote(
          `Autofilled "${d.title}" (real HD poster, backdrop, cast & intro). Enter your platform scores and click Generate!`
        );
      }
    } catch {
      setError("Failed to autofill from TMDB.");
    } finally {
      setAutofillingId(null);
    }
  };

  const handleBatchImport = async () => {
    setImportingBatch(true);
    setBatchError(null);
    setBatchResult(null);
    try {
      const res = await fetch("/api/admin/tmdb/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          yearStart: Number(batchYearStart),
          yearEnd: Number(batchYearEnd),
          type: batchType,
          industry: batchIndustry,
          limit: Number(batchLimit),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBatchError(data.error || "Batch import failed.");
        return;
      }
      setBatchResult(data);
      await fetchTitles();
    } catch {
      setBatchError("Network error while running batch import.");
    } finally {
      setImportingBatch(false);
    }
  };

  const handleManualSync = async (
    industry: "REFRESH" | "UPCOMING" | "HOLLYWOOD" | "BOLLYWOOD" | "OTHERS"
  ) => {
    setRunningSyncIndustry(industry);
    setSyncMessage(null);
    try {
      const res = await fetch("/api/admin/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ industry }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSyncMessage(data.error || "Sync failed.");
        return;
      }
      setSyncMessage(data.result?.summary || "Sync complete.");
      await Promise.all([fetchSyncStatus(), fetchTitles()]);
    } catch {
      setSyncMessage("Network error running sync.");
    } finally {
      setRunningSyncIndustry(null);
    }
  };

  const switchTab = useCallback((next: "catalog" | "critics" | "sync") => {
    setActiveTab(next);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (next === "catalog") url.searchParams.delete("tab");
      else url.searchParams.set("tab", next);
      window.history.replaceState({}, "", url.toString());
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const param = new URLSearchParams(window.location.search).get("tab");
    if (param === "critics" || param === "sync" || param === "catalog") {
      setActiveTab(param);
    }
  }, []);

  useEffect(() => {
    if (!user || user.role !== "ADMIN") return;
    fetch("/api/admin/critics", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        const pendingApps = (data.applications ?? []).filter(
          (a: { status: string }) => a.status === "PENDING"
        ).length;
        const pendingLinks = (data.approvedCritics ?? []).filter(
          (c: { hasPendingLinks: boolean }) => c.hasPendingLinks
        ).length;
        setCriticsSummary((prev) => ({ ...prev, pendingApps, pendingLinks }));
      })
      .catch(() => {});
  }, [user]);

  const handleLoadFromRss = async (rss: RssRadarItem) => {
    setLoadingRssTitleId(rss.id);
    setError(null);
    setSuccess(null);
    try {
      if (rss.inCatalogId) {
        const existing = titles.find((t) => t.id === rss.inCatalogId);
        if (existing) {
          switchTab("catalog");
          handleEdit(existing);
          if (rss.source === "INDIAN_EXPRESS" && rss.extractedScore !== null) {
            setForm((prev) => ({
              ...prev,
              indianExpressScore: String(rss.extractedScore),
            }));
            setAutofillNote(
              `Loaded "${existing.title}" for edit and pre-filled Indian Express (${rss.extractedScore}/5). Click Generate Score to update!`
            );
          } else {
            setAutofillNote(
              `Loaded "${existing.title}" for edit. Enter the ${rss.sourceLabel} score and click Generate Score!`
            );
          }
          return;
        }
      }

      // Search TMDB for cleanTitle and autofill top match
      const searchRes = await fetch(
        `/api/admin/tmdb/search?q=${encodeURIComponent(rss.cleanTitle)}&type=${rss.suggestedType}`
      );
      const searchData = await searchRes.json();
      const hits: TmdbSearchHit[] = searchData.results ?? [];
      if (hits.length === 0) {
        switchTab("catalog");
        setForm({
          ...EMPTY_FORM,
          title: rss.cleanTitle,
          type: rss.suggestedType,
          indianExpressScore:
            rss.source === "INDIAN_EXPRESS" && rss.extractedScore !== null
              ? String(rss.extractedScore)
              : "",
        });
        setTmdbQuery(rss.cleanTitle);
        setAutofillNote(
          `No exact TMDB match for "${rss.cleanTitle}". Refine the search box below to autofill.`
        );
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      const best = hits[0];
      const detailsRes = await fetch(
        `/api/admin/tmdb/details?tmdbId=${best.tmdbId}&type=${best.type}`
      );
      const detailsData = await detailsRes.json();
      if (!detailsRes.ok) {
        setError(detailsData.error || "Could not load TMDB details.");
        return;
      }

      const d = detailsData.details;
      const nextForm: FormState = {
        ...EMPTY_FORM,
        tmdbId: d.tmdbId,
        imdbId: d.imdbId,
        title: d.title,
        type: d.type,
        releaseYear: String(d.releaseYear),
        releaseDate: d.releaseDate ?? "",
        runtime: d.runtime ?? "",
        status: d.status ?? "Released",
        language: d.language,
        tagline: d.tagline ?? "",
        certification: d.certification ?? "",
        directorOrCreator: d.directorOrCreator ?? "",
        networkOrStudio: d.networkOrStudio ?? "",
        digitalReleaseDate: d.digitalReleaseDate ?? "",
        seasons: d.seasons ?? [],
        budget: d.budget !== null && d.budget !== undefined ? String(d.budget) : "",
        revenue: d.revenue !== null && d.revenue !== undefined ? String(d.revenue) : "",
        genres: (d.genres ?? []).join(", "),
        castMembers: (d.castMembers ?? []).join(", "),
        castDetails: d.castDetails ?? [],
        intro: d.intro,
        posterUrl: d.posterUrl ?? "",
        backdropUrl: d.backdropUrl ?? "",
        trailerKey: d.trailerKey ?? "",
        watchProviders: d.watchProviders ?? [],
        imdbScore: d.imdbScore !== null ? String(d.imdbScore) : "",
        rottenTomatoesScore:
          d.rottenTomatoesScore !== null ? String(d.rottenTomatoesScore) : "",
        metacriticScore:
          d.metacriticScore !== null && d.metacriticScore !== undefined
            ? String(d.metacriticScore)
            : "",
        letterboxdScore:
          d.letterboxdScore !== null && d.letterboxdScore !== undefined
            ? String(d.letterboxdScore)
            : "",
        traktScore:
          d.traktScore !== null && d.traktScore !== undefined
            ? String(d.traktScore)
            : "",
        indianExpressScore:
          rss.source === "INDIAN_EXPRESS" && rss.extractedScore !== null
            ? String(rss.extractedScore)
            : "",
      };

      const computed = computeFoundersCutFromPlatforms(
        formToPlatformInputs(nextForm)
      );
      if (computed) {
        nextForm.foundersCutScore = computed.snappedScore;
        setGeneratedPreview(computed);
      }
      setForm(nextForm);
      setAutofillNote(
        `Loaded "${d.title}" via ${rss.sourceLabel} RSS + TMDB/OMDb${
          rss.extractedScore !== null ? ` (auto-filled ${rss.extractedScore}/5)` : ""
        }. Review scores and click Publish!`
      );
      switchTab("catalog");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError("Failed to load title from RSS item.");
    } finally {
      setLoadingRssTitleId(null);
    }
  };

  const handleGenerate = () => {
    setError(null);
    const result = computeFoundersCutFromPlatforms(formToPlatformInputs(form));
    if (!result) {
      setGeneratedPreview(null);
      setError("Enter at least one platform score before clicking Generate.");
      return;
    }
    setGeneratedPreview(result);
    setForm((prev) => ({
      ...prev,
      isPersonalReview: false,
      isUpcoming: false,
      foundersCutScore: result.snappedScore,
    }));
  };

  const handleUpload = async (
    file: File,
    field: "posterUrl" | "backdropUrl"
  ) => {
    setUploadingField(field);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/upload", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Image upload failed.");
        return;
      }
      setForm((prev) => ({ ...prev, [field]: data.url }));
    } catch {
      setError("Failed to upload image.");
    } finally {
      setUploadingField(null);
    }
  };

  const handleEdit = (item: AdminTitleDTO) => {
    setError(null);
    setSuccess(null);
    setAutofillNote(null);
    const loaded: FormState = {
      id: item.id,
      tmdbId: null,
      imdbId: null,
      title: item.title,
      type: item.type,
      releaseYear: String(item.releaseYear),
      releaseDate: item.releaseDate ?? "",
      runtime: item.runtime ?? "",
      status: item.status ?? "",
      language: item.language,
      tagline: item.tagline ?? "",
      certification: item.certification ?? "",
      directorOrCreator: item.directorOrCreator ?? "",
      networkOrStudio: item.networkOrStudio ?? "",
      digitalReleaseDate: item.digitalReleaseDate ?? "",
      seasons: item.seasons ?? [],
      budget: item.budget !== null ? String(item.budget) : "",
      revenue: item.revenue !== null ? String(item.revenue) : "",
      genres: item.genres.join(", "),
      castMembers: item.castMembers.join(", "),
      castDetails: item.castDetails ?? [],
      intro: item.intro,
      posterUrl: item.posterUrl,
      backdropUrl: item.backdropUrl ?? "",
      trailerKey: item.trailerKey ?? "",
      watchProviders: item.watchProviders ?? [],
      isFeatured: item.isFeatured,
      isUpcoming: item.isUpcoming,
      isPersonalReview: item.isPersonalReview,
      foundersCutScore: item.foundersCutScore,
      foundersCutReview: item.foundersCutReview ?? "",
      imdbScore: item.imdbScore !== null ? String(item.imdbScore) : "",
      rottenTomatoesScore:
        item.rottenTomatoesScore !== null
          ? String(item.rottenTomatoesScore)
          : "",
      metacriticScore:
        item.metacriticScore !== null ? String(item.metacriticScore) : "",
      ignScore: item.ignScore !== null ? String(item.ignScore) : "",
      indianExpressScore:
        item.indianExpressScore !== null
          ? String(item.indianExpressScore)
          : "",
      toiScore: item.toiScore !== null ? String(item.toiScore) : "",
      letterboxdScore:
        item.letterboxdScore !== null ? String(item.letterboxdScore) : "",
      justWatchScore:
        item.justWatchScore !== null ? String(item.justWatchScore) : "",
      traktScore: item.traktScore !== null ? String(item.traktScore) : "",
      bollywoodHungamaScore:
        item.bollywoodHungamaScore !== null
          ? String(item.bollywoodHungamaScore)
          : "",
      moctaleScore: item.moctaleScore !== null ? String(item.moctaleScore) : "",
    };
    setForm(loaded);
    setGeneratedPreview(
      computeFoundersCutFromPlatforms(formToPlatformInputs(loaded))
    );
    switchTab("catalog");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleReset = () => {
    setForm(EMPTY_FORM);
    setGeneratedPreview(null);
    setError(null);
    setSuccess(null);
    setAutofillNote(null);
    setTmdbResults([]);
    switchTab("catalog");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!form.isUpcoming && form.foundersCutScore === null) {
      setError(
        "Click 'Generate Score' from the platforms, switch to Personal Score, or mark as Coming Soon before saving."
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        tmdbId: form.tmdbId,
        imdbId: form.imdbId,
        title: form.title,
        type: form.type,
        releaseYear: Number(form.releaseYear),
        releaseDate: form.releaseDate || null,
        runtime: form.runtime,
        status: form.status,
        language: form.language,
        tagline: form.tagline || null,
        certification: form.certification || null,
        directorOrCreator: form.directorOrCreator || null,
        networkOrStudio: form.networkOrStudio || null,
        digitalReleaseDate: form.digitalReleaseDate || null,
        seasons: form.seasons,
        budget: form.budget,
        revenue: form.revenue,
        genres: form.genres,
        castMembers: form.castMembers,
        castDetails: form.castDetails,
        intro: form.intro,
        posterUrl: form.posterUrl,
        backdropUrl: form.backdropUrl || null,
        trailerKey: form.trailerKey || null,
        watchProviders: form.watchProviders,
        isFeatured: form.isFeatured,
        isUpcoming: form.isUpcoming,
        isPersonalReview: form.isPersonalReview,
        foundersCutScore: form.isUpcoming ? 0 : form.foundersCutScore,
        foundersCutReview: form.foundersCutReview,
        ...formToPlatformInputs(form),
      };

      const isEdit = Boolean(form.id);
      const endpoint = isEdit
        ? `/api/admin/titles/${form.id}`
        : "/api/admin/titles";
      const res = await fetch(endpoint, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save title.");
        return;
      }

      const notifiedNote =
        data.notifiedUsers && data.notifiedUsers > 0
          ? ` Sent verdict alerts to ${data.notifiedUsers} waiting member(s)!`
          : "";
      setSuccess(
        isEdit
          ? `Updated "${data.title.title}" successfully.${notifiedNote}`
          : data.upgradedFromUpcoming
            ? `Upgraded "${data.title.title}" from Coming Soon to Live!${notifiedNote}`
            : `Published "${data.title.title}" to theCineMontage!${notifiedNote}`
      );
      await fetchTitles();
      if (!isEdit) {
        setForm(EMPTY_FORM);
        setGeneratedPreview(null);
        setAutofillNote(null);
      }
    } catch {
      setError("Network error while saving.");
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateReview = async () => {
    setError(null);
    setReviewGenNote(null);

    if (!form.title.trim()) {
      setError("Enter or TMDB Auto-Fill a title before generating a review.");
      return;
    }
    if (form.isUpcoming) {
      setError("Uncheck Coming Soon and set a score before generating a review.");
      return;
    }
    if (form.foundersCutScore === null) {
      setError(
        "Generate or pick The Founder's Cut Score first so the review tone matches your verdict."
      );
      return;
    }

    setGeneratingReview(true);
    try {
      const res = await fetch("/api/admin/generate-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title,
          type: form.type,
          releaseYear: Number(form.releaseYear) || new Date().getFullYear(),
          language: form.language,
          runtime: form.runtime,
          genres: form.genres,
          castMembers: form.castMembers,
          intro: form.intro,
          foundersCutScore: form.foundersCutScore,
          tmdbId: form.tmdbId,
          watchProviderNames: form.watchProviders.map((p) => p.name),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to generate AI review.");
        return;
      }
      setForm((prev) => ({
        ...prev,
        foundersCutReview: data.review,
      }));
      const tmdbNote =
        data.tmdbReviewCount > 0
          ? ` · ${data.tmdbReviewCount} viewer review${data.tmdbReviewCount === 1 ? "" : "s"} analyzed`
          : "";
      setReviewGenNote(
        `Drafted with ${data.model}${tmdbNote} — review & edit freely before saving.`
      );
    } catch {
      setError("Network error while generating AI review.");
    } finally {
      setGeneratingReview(false);
    }
  };

  const handleDelete = async (item: AdminTitleDTO) => {
    if (
      !window.confirm(
        `Delete "${item.title}" and all its Room reviews? This cannot be undone.`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/admin/titles/${item.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setTitles((prev) => prev.filter((t) => t.id !== item.id));
      if (form.id === item.id) {
        handleReset();
      }
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center pt-16">
        <Loader2 className="h-7 w-7 animate-spin text-yellow-400" />
      </div>
    );
  }

  if (!user || user.role !== "ADMIN") {
    return (
      <div className="mx-auto max-w-md px-4 pt-32 pb-20 text-center space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-yellow-400/30 bg-yellow-400/10 text-yellow-400">
          <Lock className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-black text-white">
          Founder Admin Studio
        </h1>
        <p className="text-sm text-zinc-400">
          This area is private to theCineMontage Founder. Sign in with your
          Admin account to manage titles and use the 8-platform score generator.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal("login")}
          className="rounded-full bg-yellow-400 px-6 py-2.5 text-sm font-bold text-black hover:bg-yellow-300 transition cursor-pointer"
        >
          Sign In as Founder
        </button>
      </div>
    );
  }

  const activeVerdict =
    form.foundersCutScore !== null
      ? getVerdict(form.foundersCutScore, form.type)
      : null;

  const filteredTitles = titles.filter((t) =>
    t.title.toLowerCase().includes(filterText.trim().toLowerCase())
  );
  const PAGE_SIZE = 50;
  const totalCatalogPages = Math.max(1, Math.ceil(filteredTitles.length / PAGE_SIZE));
  const safeCatalogPage = Math.min(catalogPage, totalCatalogPages);
  const paginatedTitles = filteredTitles.slice(
    (safeCatalogPage - 1) * PAGE_SIZE,
    safeCatalogPage * PAGE_SIZE
  );
  const criticsPendingBadge = criticsSummary.pendingApps + criticsSummary.pendingLinks;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-24 md:pt-32 pb-20 space-y-7">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-yellow-400/30 bg-yellow-400/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-yellow-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Private Founder Portal
          </span>
          <h1 className="mt-2 text-2xl sm:text-3xl font-black tracking-tight text-white">
            theCineMontage Admin Studio
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1">
            Organized into focused workspaces — pick a tab below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <Link
            href="/admin/monitoring"
            className="inline-flex items-center gap-2 rounded-full border border-sky-400/35 bg-sky-500/12 px-4 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/22 hover:border-sky-300/60 transition"
          >
            <BarChart3 className="h-4 w-4 text-sky-400" />
            Admin Monitoring
          </Link>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-white hover:bg-white/15 transition cursor-pointer"
          >
            <Plus className="h-4 w-4 text-yellow-400" />
            New Title
          </button>
        </div>
      </div>

      {/* Top-Level Workspace Tabs */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-[#0d1018] p-1.5">
        <button
          type="button"
          onClick={() => switchTab("catalog")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-extrabold transition cursor-pointer ${
            activeTab === "catalog"
              ? "bg-yellow-400 text-black shadow-sm"
              : "text-zinc-300 hover:text-white hover:bg-white/5"
          }`}
        >
          <Film className="h-4 w-4" />
          Catalog &amp; Editor
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-black tabular-nums ${
              activeTab === "catalog"
                ? "bg-black/15 text-black"
                : "bg-white/10 text-zinc-300"
            }`}
          >
            {titles.length.toLocaleString()}
          </span>
        </button>

        <button
          type="button"
          onClick={() => switchTab("critics")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-extrabold transition cursor-pointer ${
            activeTab === "critics"
              ? "bg-purple-500 text-white shadow-sm"
              : "text-zinc-300 hover:text-white hover:bg-white/5"
          }`}
        >
          <Star className="h-4 w-4" />
          Critics &amp; API
          {criticsPendingBadge > 0 && (
            <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-black tabular-nums">
              {criticsPendingBadge}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => switchTab("sync")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-extrabold transition cursor-pointer ${
            activeTab === "sync"
              ? "bg-emerald-500 text-black shadow-sm"
              : "text-zinc-300 hover:text-white hover:bg-white/5"
          }`}
        >
          <RefreshCw className="h-4 w-4" />
          Auto-Sync &amp; Importer
        </button>
      </div>

      {/* TAB 2: Approved Critics, API Keys & Pending Queue */}
      {activeTab === "critics" && (
        <AdminCriticsPanel onSummaryChange={setCriticsSummary} />
      )}

      {/* TAB 3: Batch Importer + Automated Daily Sync + Live RSS Review Radar */}
      {activeTab === "sync" && (
        <div className="space-y-6">
          {/* 2020-2026 TMDB + IMDb/RT Smart Batch Importer */}
          <section className="rounded-2xl border border-indigo-400/25 bg-gradient-to-br from-[#121628] via-[#10131d] to-[#0d1019] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
              <DownloadCloud className="h-5 w-5 text-indigo-400" />
              2020–2026 TMDB Batch Importer (Auto-Publish)
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Pulls popular releases from TMDB with real HD posters, hero
              backdrops, cast &amp; intros, skips duplicates, and publishes
              immediately so you can edit or add extra platform scores anytime.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span
              className={`rounded-full border px-2.5 py-1 ${
                apiStatus.tmdbConfigured
                  ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                  : "border-rose-500/30 bg-rose-500/15 text-rose-300"
              }`}
            >
              TMDB: {apiStatus.tmdbConfigured ? "Connected" : "Not Set"}
            </span>
            <span
              className={`rounded-full border px-2.5 py-1 ${
                apiStatus.omdbConfigured
                  ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                  : "border-amber-500/30 bg-amber-500/15 text-amber-300"
              }`}
              title="Uses IMDb, Rotten Tomatoes, or both when available"
            >
              OMDb (IMDb / RT):{" "}
              {apiStatus.omdbConfigured ? "Active (IMDb or RT)" : "Optional (Add Key)"}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
              From Year
            </label>
            <select
              value={batchYearStart}
              onChange={(e) => setBatchYearStart(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3 py-2 text-xs font-semibold text-white focus:border-yellow-400 focus:outline-none"
            >
              {["2020", "2021", "2022", "2023", "2024", "2025", "2026"].map(
                (y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                )
              )}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
              To Year
            </label>
            <select
              value={batchYearEnd}
              onChange={(e) => setBatchYearEnd(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3 py-2 text-xs font-semibold text-white focus:border-yellow-400 focus:outline-none"
            >
              {["2020", "2021", "2022", "2023", "2024", "2025", "2026"].map(
                (y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                )
              )}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
              Category
            </label>
            <select
              value={batchType}
              onChange={(e) => setBatchType(e.target.value as MediaType)}
              className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3 py-2 text-xs font-semibold text-white focus:border-yellow-400 focus:outline-none"
            >
              <option value="MOVIE">Movies</option>
              <option value="TV_SERIES">TV Series</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
              Industry
            </label>
            <select
              value={batchIndustry}
              onChange={(e) => setBatchIndustry(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3 py-2 text-xs font-semibold text-white focus:border-yellow-400 focus:outline-none"
            >
              <option value="ALL">All</option>
              <option value="HOLLYWOOD">Hollywood (English)</option>
              <option value="BOLLYWOOD">Bollywood (Hindi &amp; South Indian)</option>
              <option value="OTHERS">Others (Korean &amp; Japanese)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
              Batch Size
            </label>
            <select
              value={batchLimit}
              onChange={(e) => setBatchLimit(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3 py-2 text-xs font-semibold text-white focus:border-yellow-400 focus:outline-none"
            >
              <option value="10">10 titles</option>
              <option value="20">20 titles</option>
              <option value="35">35 titles</option>
              <option value="50">50 titles</option>
            </select>
          </div>

          <button
            type="button"
            disabled={importingBatch || !apiStatus.tmdbConfigured}
            onClick={handleBatchImport}
            className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-400 disabled:opacity-50 transition cursor-pointer h-[34px]"
          >
            {importingBatch ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Importing...
              </>
            ) : (
              <>
                <DownloadCloud className="h-3.5 w-3.5" />
                Pull Batch
              </>
            )}
          </button>
        </div>

        {!apiStatus.omdbConfigured && (
          <p className="text-[11px] text-amber-200/80">
            Currently verifying official <strong>IMDb IDs</strong> via TMDB.
            Drop a free{" "}
            <code className="rounded bg-black/40 px-1 py-0.5 text-amber-300">
              OMDB_API_KEY
            </code>{" "}
            into <code className="rounded bg-black/40 px-1 py-0.5">.env</code>{" "}
            to strictly require and auto-fill both live{" "}
            <strong>IMDb</strong> and <strong>Rotten Tomatoes</strong> scores.
          </p>
        )}

        {batchError && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
            {batchError}
          </div>
        )}

        {batchResult && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-200 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
              <span>
                Imported {batchResult.imported} new{" "}
                {batchType === "TV_SERIES" ? "TV series" : "movies"} live!
              </span>
              <span className="text-[11px] text-emerald-300/80">
                Both IMDb+RT: {batchResult.countBoth} • IMDb only:{" "}
                {batchResult.countImdbOnly} • RT/Meta: {batchResult.countRtOnly}
                {batchResult.countTmdbFallback
                  ? ` • TMDB fallback: ${batchResult.countTmdbFallback}`
                  : ""}{" "}
                | Skipped: {batchResult.skippedExisting} existing •{" "}
                {batchResult.skippedNoImdb + batchResult.skippedNoRatings} unrated
              </span>
            </div>
            {batchResult.importedTitles.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {batchResult.importedTitles.map((t) => (
                  <span
                    key={`${t.title}-${t.year}`}
                    className="rounded-md bg-black/35 border border-emerald-400/20 px-2 py-0.5 text-[11px] text-white"
                  >
                    {t.title} ({t.year}) — {formatScore(t.score)}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Automated Daily Sync (3x/day ET) + Live RSS Review Radar */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Daily Auto-Sync Schedule & Audit Log */}
        <div className="lg:col-span-6 rounded-2xl border border-emerald-400/20 bg-[#10131d] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                <Clock className="h-4 w-4 text-emerald-400" />
                Daily Auto-Sync Schedule (GMT / UTC)
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Runs automatically 4x/day on AWS in GMT (02:00 score &amp; box
                office refresh + 07:00 / 09:00 / 11:00 new releases). Personal
                scores are never overwritten.
              </p>
            </div>
            <button
              type="button"
              disabled={runningSyncIndustry !== null}
              onClick={() => handleManualSync("UPCOMING")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-400/10 px-3 py-1.5 text-[11px] font-bold text-amber-300 hover:bg-amber-400/20 disabled:opacity-50 transition cursor-pointer shrink-0"
            >
              {runningSyncIndustry === "UPCOMING" ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <DownloadCloud className="h-3 w-3" />
              )}
              Pull Coming Soon
            </button>
          </div>

          <div className="space-y-2.5">
            {(syncSchedule.length > 0
              ? syncSchedule
              : [
                  {
                    industry: "REFRESH" as const,
                    timeET: "02:00 AM GMT",
                    label: "Score & Box Office Refresh",
                    languages:
                      "Active 90-day titles + 30 rotating catalog titles (IMDb, RT, Metacritic, Revenue & Status)",
                  },
                  {
                    industry: "HOLLYWOOD" as const,
                    timeET: "07:00 AM GMT",
                    label: "Hollywood (Movies & TV Series)",
                    languages: "English",
                  },
                  {
                    industry: "BOLLYWOOD" as const,
                    timeET: "09:00 AM GMT",
                    label: "Bollywood (Movies & TV Series)",
                    languages: "Hindi, Tamil, Telugu, Malayalam, Kannada",
                  },
                  {
                    industry: "OTHERS" as const,
                    timeET: "11:00 AM GMT",
                    label: "Others (Movies & TV Series)",
                    languages: "Korean, Japanese",
                  },
                ]
            ).map((slot) => (
              <div
                key={slot.industry}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                        slot.industry === "REFRESH"
                          ? "bg-sky-500/15 border-sky-500/30 text-sky-300"
                          : "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                      }`}
                    >
                      {slot.timeET}
                    </span>
                    <span className="text-xs font-bold text-white truncate">
                      {slot.label}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500 mt-0.5 truncate">
                    {slot.languages}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={runningSyncIndustry !== null}
                  onClick={() => handleManualSync(slot.industry)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-zinc-200 hover:border-emerald-400/50 hover:text-emerald-300 disabled:opacity-50 transition cursor-pointer shrink-0"
                >
                  {runningSyncIndustry === slot.industry ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Play className="h-3 w-3" />
                  )}
                  {slot.industry === "REFRESH" ? "Refresh Now" : "Run Now"}
                </button>
              </div>
            ))}
          </div>

          {syncMessage && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
              {syncMessage}
            </div>
          )}

          {syncRuns.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-white/10">
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Recent Auto-Sync Runs
              </p>
              <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                {syncRuns.slice(0, 6).map((run) => (
                  <div
                    key={run.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-[#08090d] border border-white/5 px-3 py-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <span
                        className={`font-bold ${
                          run.status === "SUCCESS"
                            ? "text-emerald-300"
                            : "text-rose-400"
                        }`}
                      >
                        {run.industry}
                      </span>{" "}
                      <span className="text-zinc-500">({run.trigger})</span>
                      <p className="text-zinc-300 truncate">
                        {run.summary || `+${run.importedCount} added`}
                      </p>
                    </div>
                    <span className="text-[10px] text-zinc-500 shrink-0 tabular-nums">
                      {new Date(run.createdAt).toLocaleString(undefined, {
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Live RSS Review Radar (IGN + Indian Express + Bollywood Hungama) */}
        <div className="lg:col-span-6 rounded-2xl border border-amber-400/20 bg-[#10131d] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                <Rss className="h-4 w-4 text-amber-400" />
                Live RSS Review Radar
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Fresh reviews from IGN (Movies &amp; TV), Indian Express
                (auto-reads /5 stars), &amp; Bollywood Hungama.
              </p>
            </div>
            <button
              type="button"
              disabled={loadingRss}
              onClick={fetchRssRadar}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-400/10 px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-400/20 disabled:opacity-50 transition cursor-pointer shrink-0"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingRss ? "animate-spin" : ""}`}
              />
              {rssItems.length > 0 ? "Refresh" : "Load Live RSS"}
            </button>
          </div>

          {rssItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 bg-[#08090d] p-6 text-center space-y-2">
              <p className="text-xs text-zinc-400">
                Click <strong className="text-amber-300">Load Live RSS</strong>{" "}
                to scan the newest IGN, Indian Express &amp; Bollywood Hungama
                reviews and 1-click load any title into the editor.
              </p>
            </div>
          ) : (
            <div className="max-h-72 overflow-y-auto divide-y divide-white/5 rounded-xl border border-white/10 bg-[#08090d]">
              {rssItems.map((item) => (
                <div
                  key={item.id}
                  className="p-3 flex items-center justify-between gap-3 hover:bg-white/[0.02]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                        {item.sourceLabel}
                      </span>
                      {item.extractedScore !== null && (
                        <span className="rounded bg-emerald-500/20 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300 tabular-nums">
                          {item.extractedScore}/{item.extractedMax ?? 5}
                        </span>
                      )}
                      {item.inCatalogId ? (
                        <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                          In Catalog
                        </span>
                      ) : (
                        <span className="rounded bg-yellow-400/15 px-1.5 py-0.5 text-[10px] font-semibold text-yellow-300">
                          New
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-bold text-white truncate">
                      {item.cleanTitle}
                    </p>
                    <p className="text-[11px] text-zinc-500 truncate">
                      {item.headline}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:text-white hover:bg-white/10 transition"
                      title={`Open on ${item.sourceLabel}`}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      disabled={loadingRssTitleId === item.id}
                      onClick={() => handleLoadFromRss(item)}
                      className="rounded-lg bg-yellow-400/15 border border-yellow-400/35 px-2.5 py-1 text-[11px] font-bold text-yellow-300 hover:bg-yellow-400/25 disabled:opacity-50 transition cursor-pointer"
                    >
                      {loadingRssTitleId === item.id
                        ? "Loading..."
                        : item.inCatalogId
                          ? "Edit"
                          : "Autofill"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
        </div>
      )}

      {/* TAB 1: Editor + Score Generator + Published Catalog */}
      {activeTab === "catalog" && (
        <div className="space-y-8">
      {/* Editor + Score Generator */}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-7">
        {/* Left: Title Details + 1-Click TMDB Autofill */}
        <div className="lg:col-span-6 rounded-2xl border border-white/10 bg-[#10131d] p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-white">
              {form.id ? "Edit Title" : "1. Movie / TV Series Details"}
            </h2>
            {form.id && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-400 hover:text-white cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Cancel Edit
              </button>
            )}
          </div>

          {/* 1-Click TMDB Search & Autofill Box */}
          {apiStatus.tmdbConfigured && (
            <div className="rounded-xl border border-yellow-400/25 bg-[#0a0d16] p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-yellow-300">
                  <Wand2 className="h-3.5 w-3.5" />
                  1-Click TMDB Autofill ({form.type === "TV_SERIES" ? "TV Series" : "Movies"})
                </span>
                <span className="text-[10px] text-zinc-400">
                  Fills poster, backdrop, cast &amp; intro
                </span>
              </div>

              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    value={tmdbQuery}
                    onChange={(e) => setTmdbQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleTmdbSearch();
                      }
                    }}
                    placeholder={`Search TMDB for a ${form.type === "TV_SERIES" ? "TV show" : "movie"}...`}
                    className="w-full rounded-lg border border-white/10 bg-[#111524] pl-8 pr-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleTmdbSearch}
                  disabled={searchingTmdb || tmdbQuery.trim().length < 2}
                  className="rounded-lg bg-yellow-400 px-3.5 py-2 text-xs font-bold text-black hover:bg-yellow-300 disabled:opacity-50 transition cursor-pointer shrink-0 inline-flex items-center gap-1.5"
                >
                  {searchingTmdb && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  Search
                </button>
              </div>

              {tmdbResults.length > 0 && (
                <div className="max-h-64 overflow-y-auto divide-y divide-white/5 rounded-lg border border-white/10 bg-[#08090d]">
                  {tmdbResults.map((hit) => (
                    <button
                      key={hit.tmdbId}
                      type="button"
                      disabled={autofillingId === hit.tmdbId}
                      onClick={() => handleTmdbAutofill(hit)}
                      className="w-full flex items-center gap-3 p-2.5 text-left hover:bg-white/5 transition cursor-pointer"
                    >
                      {hit.posterUrl ? (
                        <img
                          src={hit.posterUrl}
                          alt={hit.title}
                          className="h-12 w-8 rounded object-cover shrink-0 border border-white/10"
                        />
                      ) : (
                        <div className="h-12 w-8 rounded bg-white/5 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-white truncate">
                          {hit.title}{" "}
                          {hit.releaseYear && (
                            <span className="text-zinc-400 font-normal">
                              ({hit.releaseYear})
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate">
                          {hit.language} • TMDB {hit.voteAverage}/10
                        </p>
                      </div>
                      <span className="rounded-md bg-yellow-400/15 border border-yellow-400/30 px-2 py-1 text-[10px] font-bold text-yellow-300 shrink-0">
                        {autofillingId === hit.tmdbId ? "Loading..." : "Autofill"}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {autofillNote && (
                <p className="text-[11px] text-emerald-300">{autofillNote}</p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Title *
              </label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Dune: Part Two"
                className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Category *
              </label>
              <div className="flex rounded-xl bg-[#08090d] border border-white/10 p-1">
                {(["MOVIE", "TV_SERIES"] as MediaType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setForm({ ...form, type: t });
                      setTmdbResults([]);
                    }}
                    className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition cursor-pointer ${
                      form.type === t
                        ? "bg-yellow-400 text-black"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    {t === "MOVIE" ? "Movie" : "TV Series"}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Release Year *
              </label>
              <input
                type="number"
                required
                min={1920}
                max={2035}
                value={form.releaseYear}
                onChange={(e) =>
                  setForm({ ...form, releaseYear: e.target.value })
                }
                className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5 text-sm text-white focus:border-yellow-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Release Date
              </label>
              <input
                type="date"
                value={form.releaseDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm({
                    ...form,
                    releaseDate: val,
                    releaseYear: val ? val.slice(0, 4) : form.releaseYear,
                  });
                }}
                className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5 text-sm text-white focus:border-yellow-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Runtime / Seasons
              </label>
              <input
                type="text"
                value={form.runtime}
                onChange={(e) => setForm({ ...form, runtime: e.target.value })}
                placeholder={
                  form.type === "TV_SERIES" ? "e.g. 2 Seasons" : "e.g. 2h 46m"
                }
                className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Original Language
              </label>
              <input
                type="text"
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value })}
                placeholder="English, Hindi, Korean..."
                className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Status
              </label>
              <input
                type="text"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                placeholder="Released, Returning Series, Ended..."
                className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Budget (USD)
              </label>
              <input
                type="text"
                value={form.budget}
                onChange={(e) => setForm({ ...form, budget: e.target.value })}
                placeholder="e.g. 225000000"
                className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Revenue (USD)
              </label>
              <input
                type="text"
                value={form.revenue}
                onChange={(e) => setForm({ ...form, revenue: e.target.value })}
                placeholder="e.g. 714000000"
                className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Genres (comma-separated)
              </label>
              <input
                type="text"
                value={form.genres}
                onChange={(e) => setForm({ ...form, genres: e.target.value })}
                placeholder="Sci-Fi, Adventure, Drama"
                className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Cast (comma-separated)
              </label>
              <input
                type="text"
                value={form.castMembers}
                onChange={(e) =>
                  setForm({ ...form, castMembers: e.target.value })
                }
                placeholder="Timothée Chalamet, Zendaya, Rebecca Ferguson"
                className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Short Intro *
              </label>
              <textarea
                rows={3}
                required
                value={form.intro}
                onChange={(e) => setForm({ ...form, intro: e.target.value })}
                placeholder="A crisp 2–3 sentence intro about the story..."
                className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none resize-none"
              />
            </div>

            {/* Poster URL + File Upload + Live Preview */}
            <div className="sm:col-span-2 space-y-2">
              <label className="block text-xs font-semibold text-zinc-300">
                Poster Image * (Autofilled, Paste URL, or Upload)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  required
                  value={form.posterUrl}
                  onChange={(e) =>
                    setForm({ ...form, posterUrl: e.target.value })
                  }
                  placeholder="https://image.tmdb.org/t/p/w500/..."
                  className="flex-1 rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
                />
                <label className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-white/15 transition cursor-pointer shrink-0">
                  {uploadingField === "posterUrl" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4 text-yellow-400" />
                  )}
                  Upload
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUpload(f, "posterUrl");
                    }}
                  />
                </label>
              </div>
              {form.posterUrl && (
                <div className="flex items-center gap-3 pt-1">
                  <img
                    src={form.posterUrl}
                    alt="Poster preview"
                    className="h-20 w-14 rounded-lg object-cover border border-white/15"
                  />
                  <span className="text-[11px] text-zinc-400">
                    Poster preview loaded
                  </span>
                </div>
              )}
            </div>

            {/* Backdrop URL + Upload */}
            <div className="sm:col-span-2 space-y-2">
              <label className="block text-xs font-semibold text-zinc-300">
                Wide Hero Backdrop (optional — falls back to poster)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={form.backdropUrl}
                  onChange={(e) =>
                    setForm({ ...form, backdropUrl: e.target.value })
                  }
                  placeholder="Optional widescreen artwork URL"
                  className="flex-1 rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
                />
                <label className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-white/15 transition cursor-pointer shrink-0">
                  {uploadingField === "backdropUrl" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4 text-zinc-300" />
                  )}
                  Upload
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUpload(f, "backdropUrl");
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Official YouTube Trailer (optional — auto-filled from TMDB, paste URL or 11-char ID)
              </label>
              <input
                type="text"
                value={form.trailerKey}
                onChange={(e) => setForm({ ...form, trailerKey: e.target.value })}
                placeholder="e.g. https://www.youtube.com/watch?v=... or dQw4w9WgXcQ"
                className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 space-y-2.5">
              <label className="flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-zinc-200">
                <input
                  type="checkbox"
                  checked={form.isFeatured}
                  onChange={(e) =>
                    setForm({ ...form, isFeatured: e.target.checked })
                  }
                  className="h-4 w-4 rounded accent-yellow-400"
                />
                Feature this title in the Netflix-style Home Hero Banner
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-amber-200">
                <input
                  type="checkbox"
                  checked={form.isUpcoming}
                  onChange={(e) =>
                    setForm({ ...form, isUpcoming: e.target.checked })
                  }
                  className="h-4 w-4 rounded accent-amber-400"
                />
                Coming Soon (Hide score until reviewed — unchecking &amp; saving triggers Notify Me alerts!)
              </label>
            </div>
          </div>
        </div>

        {/* Right: The Founder's Cut Score Generator */}
        <div className="lg:col-span-6 rounded-2xl border border-yellow-400/25 bg-[#10131d] p-5 sm:p-6 space-y-5 flex flex-col justify-between">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-yellow-400" />
                2. The Founder&apos;s Cut Generator
              </h2>
              <span className="rounded-full bg-white/5 border border-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Private Inputs
              </span>
            </div>

            <div className="flex rounded-xl bg-[#08090d] border border-white/10 p-1">
              <button
                type="button"
                onClick={() => setForm({ ...form, isPersonalReview: false })}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                  !form.isPersonalReview
                    ? "bg-yellow-400 text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <Calculator className="h-3.5 w-3.5" />
                Generate from {PLATFORM_CONFIGS.length} Platforms
              </button>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    isPersonalReview: true,
                    foundersCutScore: form.foundersCutScore ?? 4,
                  })
                }
                className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                  form.isPersonalReview
                    ? "bg-yellow-400 text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <UserCheck className="h-3.5 w-3.5" />
                My Personal Score
              </button>
            </div>

            {!form.isPersonalReview ? (
              <div className="space-y-4">
                <p className="text-xs text-zinc-400">
                  Enter available scores in each platform&apos;s native scale
                  (leave blank if unavailable), then click{" "}
                  <strong className="text-white">Generate Score</strong>.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {PLATFORM_CONFIGS.map((cfg) => (
                    <div
                      key={cfg.key}
                      className="rounded-xl border border-white/10 bg-[#08090d] px-3 py-2.5"
                    >
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <label className="font-bold text-zinc-200">
                          {cfg.label}
                        </label>
                        <span className="font-semibold text-zinc-500">
                          {cfg.unit}
                        </span>
                      </div>
                      <input
                        type="number"
                        min={0}
                        max={cfg.max}
                        step={cfg.step}
                        value={form[cfg.key]}
                        onChange={(e) =>
                          setForm({ ...form, [cfg.key]: e.target.value })
                        }
                        placeholder={cfg.placeholder}
                        className="w-full bg-transparent text-sm font-semibold text-white placeholder-zinc-600 focus:outline-none tabular-nums"
                      />
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleGenerate}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-yellow-400 to-amber-500 py-3 text-sm font-black text-black hover:from-yellow-300 hover:to-amber-400 shadow-lg shadow-yellow-500/20 transition cursor-pointer"
                >
                  <Calculator className="h-4 w-4" />
                  Generate Founder&apos;s Cut Score &amp; Verdict
                </button>

                {generatedPreview && (
                  <div className="rounded-xl border border-white/10 bg-[#08090d] p-3.5 text-xs space-y-2">
                    <div className="flex items-center justify-between text-zinc-400">
                      <span>
                        Normalized from{" "}
                        <strong className="text-white">
                          {generatedPreview.sourceCount}/{PLATFORM_CONFIGS.length}
                        </strong>{" "}
                        platforms
                      </span>
                      <span className="tabular-nums">
                        Raw avg:{" "}
                        <strong className="text-zinc-200">
                          {generatedPreview.rawAverage.toFixed(2)} / 5
                        </strong>
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {generatedPreview.breakdown.map((item) => (
                        <span
                          key={item.key}
                          className="rounded-md bg-white/5 border border-white/10 px-2 py-0.5 text-[11px] text-zinc-300 tabular-nums"
                        >
                          {item.label}: {item.normalizedOutOf5.toFixed(2)}/5
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <SteppedScorePicker
                value={form.foundersCutScore ?? 4}
                onChange={(s) => setForm({ ...form, foundersCutScore: s })}
                mediaType={form.type}
                label="Your Direct Founder's Cut Score"
              />
            )}

            {!form.isUpcoming && activeVerdict && form.foundersCutScore !== null && (
              <div className="rounded-2xl border border-yellow-400/40 bg-yellow-400/10 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-yellow-300">
                    Public Result — The Founder&apos;s Cut
                  </span>
                  <span className="text-2xl font-black text-white tabular-nums">
                    {formatScore(form.foundersCutScore)}{" "}
                    <span className="text-sm font-bold text-zinc-400">/ 5</span>
                  </span>
                </div>
                <div
                  className={`rounded-lg border px-3 py-2 text-xs font-bold ${activeVerdict.badgeClass}`}
                >
                  {activeVerdict.message}
                </div>
              </div>
            )}

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="block text-xs font-semibold text-zinc-300">
                  Founder&apos;s Cut Written Review (optional)
                </label>
                <div className="flex items-center gap-2">
                  {form.foundersCutReview.trim().length > 0 && (
                    <span className="text-[11px] text-zinc-500 tabular-nums">
                      {form.foundersCutReview.trim().split(/\s+/).length} words
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={generatingReview || form.isUpcoming}
                    onClick={handleGenerateReview}
                    className="inline-flex items-center gap-1 rounded-lg border border-yellow-400/40 bg-yellow-400/15 px-2.5 py-1 text-[11px] font-bold text-yellow-300 hover:bg-yellow-400/25 disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer"
                    title="Generate a CineMontage-style plain-English review matching the current score"
                  >
                    {generatingReview ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Sparkles className="h-3 w-3" />
                    )}
                    {generatingReview ? "Generating..." : "Generate Review"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowReviewEditorModal(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-semibold text-zinc-300 hover:border-yellow-400/50 hover:text-yellow-300 transition cursor-pointer"
                    title="Open large full-width review editor"
                  >
                    <Maximize2 className="h-3 w-3" />
                    Expand
                  </button>
                </div>
              </div>
              {reviewGenNote && (
                <div className="mb-2 rounded-lg border border-yellow-400/25 bg-yellow-400/10 px-3 py-1.5 text-[11px] text-yellow-200">
                  ✨ {reviewGenNote}
                </div>
              )}
              <textarea
                rows={10}
                value={form.foundersCutReview}
                onChange={(e) =>
                  setForm({ ...form, foundersCutReview: e.target.value })
                }
                placeholder="Write your personal take if you've watched it, or leave blank to display just the score & verdict..."
                className="w-full min-h-[220px] rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5 text-sm leading-relaxed text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none resize-y"
              />
              <p className="mt-1 text-[11px] text-zinc-500">
                Drag bottom-right corner to resize, or click Expand for full-screen editing.
              </p>
            </div>

            {/* Per-Season Scores & Reviews Manager (TV Series only) */}
            {form.type === "TV_SERIES" && form.seasons.length > 0 && (
              <div className="rounded-2xl border border-white/10 bg-[#08090d] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-yellow-400">
                      Season Scores &amp; Reviews ({form.seasons.length})
                    </h4>
                    <p className="text-[11px] text-zinc-400">
                      Override any season&apos;s score or write a personal season review.
                    </p>
                  </div>
                  {form.id && (
                    <button
                      type="button"
                      disabled={generatingSeasons || form.isUpcoming}
                      onClick={async () => {
                        if (!form.id) return;
                        setGeneratingSeasons(true);
                        setSeasonGenNote(null);
                        setError(null);
                        try {
                          const res = await fetch("/api/admin/generate-season-reviews", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ titleId: form.id }),
                          });
                          const data = await res.json();
                          if (!res.ok) {
                            setError(data.error || "Season review generation failed.");
                            return;
                          }
                          if (data.title?.seasons) {
                            setForm((prev) => ({
                              ...prev,
                              seasons: data.title.seasons,
                            }));
                          }
                          setSeasonGenNote(
                            data.generatedCount > 0
                              ? `Generated ${data.generatedCount} season ${data.generatedCount === 1 ? "review" : "reviews"} (${data.model}).`
                              : data.message || "All seasons already have reviews."
                          );
                          fetchTitles();
                        } catch {
                          setError("Network error while generating season reviews.");
                        } finally {
                          setGeneratingSeasons(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-yellow-400/40 bg-yellow-400/15 px-2.5 py-1 text-[11px] font-bold text-yellow-300 hover:bg-yellow-400/25 disabled:opacity-45 transition cursor-pointer"
                    >
                      {generatingSeasons ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Sparkles className="h-3 w-3" />
                      )}
                      {generatingSeasons ? "Generating..." : "Generate Season Reviews"}
                    </button>
                  )}
                </div>

                {seasonGenNote && (
                  <div className="rounded-lg border border-yellow-400/25 bg-yellow-400/10 px-3 py-1.5 text-[11px] text-yellow-200">
                    ✨ {seasonGenNote}
                  </div>
                )}

                <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                  {form.seasons.map((season, idx) => {
                    const isExpanded = expandedSeasonNum === season.seasonNumber;
                    return (
                      <div
                        key={season.seasonNumber}
                        className="rounded-xl border border-white/10 bg-[#10131d] p-3 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSeasonNum(
                                isExpanded ? null : season.seasonNumber
                              )
                            }
                            className="text-left flex items-center gap-2 min-w-0 cursor-pointer"
                          >
                            <span className="text-xs font-extrabold text-white">
                              {season.name}
                            </span>
                            <span className="text-[11px] text-zinc-400">
                              {season.episodeCount ? `${season.episodeCount} eps` : ""}
                              {season.airDate ? ` · ${season.airDate.slice(0, 4)}` : ""}
                            </span>
                            {season.review && (
                              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                                {season.isPersonalReview ? "Personal" : "AI Review"}
                              </span>
                            )}
                          </button>

                          <div className="flex items-center gap-2">
                            <select
                              value={season.score !== null ? String(season.score) : ""}
                              onChange={(e) => {
                                const val = e.target.value;
                                const nextScore = val === "" ? null : Number(val);
                                setForm((prev) => ({
                                  ...prev,
                                  seasons: prev.seasons.map((s, sIdx) =>
                                    sIdx === idx
                                      ? {
                                          ...s,
                                          score: nextScore,
                                          isManualScore: nextScore !== null,
                                        }
                                      : s
                                  ),
                                }));
                              }}
                              className="rounded-lg border border-white/15 bg-[#08090d] px-2 py-1 text-[11px] font-bold text-white focus:border-yellow-400 focus:outline-none"
                              aria-label={`${season.name} score`}
                            >
                              <option value="">Auto / Unrated</option>
                              {STEPPED_SCALE.filter((n) => n > 0).map((s) => (
                                <option key={s} value={String(s)}>
                                  {formatScore(s)} / 5
                                </option>
                              ))}
                            </select>

                            <button
                              type="button"
                              onClick={() =>
                                setExpandedSeasonNum(
                                  isExpanded ? null : season.seasonNumber
                                )
                              }
                              className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-bold text-zinc-300 hover:text-white cursor-pointer"
                            >
                              {isExpanded ? "Hide" : "Edit Review"}
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="space-y-2 pt-2 border-t border-white/10">
                            <textarea
                              rows={5}
                              value={season.review ?? ""}
                              onChange={(e) => {
                                const text = e.target.value;
                                setForm((prev) => ({
                                  ...prev,
                                  seasons: prev.seasons.map((s, sIdx) =>
                                    sIdx === idx
                                      ? {
                                          ...s,
                                          review: text,
                                          isPersonalReview: text.trim().length > 0,
                                        }
                                      : s
                                  ),
                                }));
                              }}
                              placeholder={`Write or edit theCineMontage review for ${season.name}...`}
                              className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3 py-2 text-xs leading-relaxed text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none resize-y"
                            />
                            <div className="flex items-center justify-between text-[10px] text-zinc-400">
                              <span>
                                {season.isPersonalReview
                                  ? "Locked as Founder Personal Review (auto-sync won't overwrite)."
                                  : "AI-generated or empty (auto-sync can populate)."}
                              </span>
                              {season.isPersonalReview && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setForm((prev) => ({
                                      ...prev,
                                      seasons: prev.seasons.map((s, sIdx) =>
                                        sIdx === idx
                                          ? { ...s, isPersonalReview: false }
                                          : s
                                      ),
                                    }))
                                  }
                                  className="text-yellow-300 hover:underline cursor-pointer"
                                >
                                  Unlock for AI
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-3 pt-4 border-t border-white/10">
            {error && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                {error}
              </div>
            )}
            {success && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {success}
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white py-3 text-sm font-black text-black hover:bg-yellow-400 disabled:opacity-60 transition cursor-pointer"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {form.id ? "Save Changes" : "Publish to theCineMontage"}
            </button>
          </div>
        </div>
      </form>

      {/* Catalog Management Table */}
      <section className="rounded-2xl border border-white/10 bg-[#10131d] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-black text-white">
              Published Catalog ({titles.length})
            </h2>
            <p className="text-xs text-zinc-400">
              Click Edit on any title to update its 8-platform scores or switch
              to your personal review.
            </p>
          </div>
          <input
            type="text"
            value={filterText}
            onChange={(e) => {
              setFilterText(e.target.value);
              setCatalogPage(1);
            }}
            placeholder="Filter catalog..."
            className="w-full sm:w-64 rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
          />
        </div>

        {loadingTitles ? (
          <div className="py-12 text-center">
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-yellow-400" />
          </div>
        ) : filteredTitles.length === 0 ? (
          <div className="py-12 text-center text-sm text-zinc-400">
            No titles found.
          </div>
        ) : (
          <div className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[640px]">
              <thead>
                <tr className="border-b border-white/10 text-zinc-400 uppercase tracking-wider text-[11px]">
                  <th className="py-3 pr-4">Title</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3">Founder&apos;s Cut</th>
                  <th className="py-3 px-3">Source Mode</th>
                  <th className="py-3 px-3">The Room</th>
                  <th className="py-3 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {paginatedTitles.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-white/[0.02] transition"
                  >
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={item.posterUrl}
                          alt={item.title}
                          className="h-12 w-8 rounded object-cover border border-white/10 shrink-0"
                        />
                        <div>
                          <p className="font-bold text-white text-sm">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-zinc-500">
                            {item.releaseYear} • {item.language}
                            {item.isFeatured && (
                              <span className="ml-2 text-yellow-400 font-semibold">
                                ★ Featured
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-zinc-300 font-semibold">
                      {item.type === "TV_SERIES" ? "TV Series" : "Movie"}
                    </td>
                    <td className="py-3 px-3">
                      {item.isUpcoming ? (
                        <span className="rounded-md border border-amber-400/35 bg-amber-400/15 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                          Coming Soon ({item.notifyCount} waiting)
                        </span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-yellow-400 px-2 py-0.5 font-black text-black tabular-nums">
                            {formatScore(item.foundersCutScore)}
                          </span>
                          <span className="text-zinc-300 line-clamp-1 max-w-[200px]">
                            {item.foundersCutVerdict.shortTag}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      {item.isPersonalReview ? (
                        <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                          Personal
                        </span>
                      ) : (
                        <span className="rounded-full bg-sky-500/15 border border-sky-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300">
                          Multi-Site Mix
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-zinc-300 tabular-nums">
                      {item.roomScore !== null
                        ? `${formatScore(item.roomScore)} (${item.roomReviewCount})`
                        : "No reviews"}
                    </td>
                    <td className="py-3 pl-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          href={`/title/${item.slug}`}
                          className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:text-white hover:bg-white/10 transition"
                          title="View live page"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleEdit(item)}
                          className="rounded-lg border border-white/10 p-1.5 text-zinc-300 hover:border-yellow-400/50 hover:text-yellow-300 transition cursor-pointer"
                          title="Edit"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:border-rose-500/40 hover:text-rose-400 transition cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {totalCatalogPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10 text-xs text-zinc-400">
              <span className="tabular-nums">
                Showing{" "}
                <strong className="text-white">
                  {((safeCatalogPage - 1) * PAGE_SIZE + 1).toLocaleString()}–
                  {Math.min(safeCatalogPage * PAGE_SIZE, filteredTitles.length).toLocaleString()}
                </strong>{" "}
                of <strong className="text-white">{filteredTitles.length.toLocaleString()}</strong> titles
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safeCatalogPage <= 1}
                  onClick={() => setCatalogPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:bg-white/10 disabled:opacity-40 transition cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <span className="text-xs font-bold text-zinc-300 tabular-nums">
                  Page {safeCatalogPage} / {totalCatalogPages}
                </span>
                <button
                  type="button"
                  disabled={safeCatalogPage >= totalCatalogPages}
                  onClick={() => setCatalogPage((p) => Math.min(totalCatalogPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:bg-white/10 disabled:opacity-40 transition cursor-pointer"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
          </div>
        )}
      </section>
        </div>
      )}

      {/* Full-Screen Founder's Cut Review Editor Modal */}
      {showReviewEditorModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 sm:p-6"
          onClick={() => setShowReviewEditorModal(false)}
        >
          <div
            className="flex flex-col w-full max-w-4xl h-[85vh] rounded-2xl border border-white/15 bg-[#0e1017] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-white">
                  The Founder&apos;s Cut — Written Review
                  {form.title ? ` (${form.title})` : ""}
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {form.foundersCutReview.trim()
                    ? `${form.foundersCutReview.trim().split(/\s+/).length} words · ${form.foundersCutReview.length} characters`
                    : "Start writing your review below — paragraph breaks are preserved."}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={generatingReview || form.isUpcoming}
                  onClick={handleGenerateReview}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-yellow-400/40 bg-yellow-400/15 px-3 py-2 text-xs font-bold text-yellow-300 hover:bg-yellow-400/25 disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  {generatingReview ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  {generatingReview ? "Generating..." : "Generate Review"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowReviewEditorModal(false)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-yellow-400 px-3.5 py-2 text-xs font-black text-black hover:bg-yellow-300 transition cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  Done Editing
                </button>
              </div>
            </div>
            <div className="flex-1 p-4 sm:p-5 overflow-hidden">
              <textarea
                autoFocus
                value={form.foundersCutReview}
                onChange={(e) =>
                  setForm({ ...form, foundersCutReview: e.target.value })
                }
                placeholder="Write your full review here..."
                className="w-full h-full rounded-xl border border-white/10 bg-[#08090d] p-4 text-sm sm:text-base leading-relaxed text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none resize-none"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
