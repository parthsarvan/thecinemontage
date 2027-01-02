"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  KeyRound,
  Link2,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  XCircle,
} from "lucide-react";
import { formatScore } from "@/lib/scoring";

interface AdminCriticApplication {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  userVerified: boolean;
  userIsCritic: boolean;
  userReviewCount: number;
  publicationName: string;
  existingPlatforms: string | null;
  portfolioLinks: string;
  verifiedImportDomains?: string[];
  bio: string;
  status: "PENDING" | "APPROVED" | "DECLINED" | "REVOKED";
  adminNotes: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

interface ApprovedCriticItem {
  userId: string;
  name: string;
  email: string;
  publication: string | null;
  approvedAt: string | null;
  reviewCount: number;
  criticBio: string | null;
  liveLinks: Array<{ url: string; label: string }>;
  hasPendingLinks: boolean;
  pendingLinks: Array<{ url: string; label: string }>;
  pendingLinksAt: string | null;
}

interface PendingCriticTitleItem {
  id: string;
  userId: string;
  criticName: string;
  criticPublication: string | null;
  sourceUrl: string;
  rawTitle: string;
  extractedTitle: string;
  mediaType: "MOVIE" | "TV_SERIES" | null;
  seasonNumber: number;
  releaseYear: number | null;
  imdbId: string | null;
  tmdbId: number | null;
  origin: string;
  originalRating: string | null;
  score: number | null;
  excerpt: string | null;
  createdAt: string;
}

interface AdminCriticApiKeyItem {
  id: string;
  userId: string;
  criticName: string;
  criticEmail: string;
  criticPublication: string | null;
  criticActive: boolean;
  label: string;
  keyPrefix: string;
  mode: "DRY_RUN_ONLY" | "LIVE";
  totalSubmissions: number;
  todayWrites: number;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

interface AdminCriticApiSubmissionItem {
  id: string;
  criticName: string;
  criticPublication: string | null;
  keyLabel: string;
  keyPrefix: string;
  rawTitle: string;
  imdbId: string | null;
  tmdbId: number | null;
  mediaType: "MOVIE" | "TV_SERIES" | null;
  seasonNumber: number;
  score: number;
  status: "PUBLISHED" | "SKIPPED" | "QUEUED" | "NEEDS_VERIFICATION" | "DISMISSED";
  statusMessage: string | null;
  titleSlug: string | null;
  matchedTitle: string | null;
  createdAt: string;
}

interface AdminPublicationItem {
  id: string | null;
  slug: string;
  name: string;
  websiteUrl: string | null;
  logoUrl: string | null;
  bio: string | null;
  isConfigured: boolean;
  contributorCount: number;
  reviewCount: number;
  avgScore: number | null;
  contributors: Array<{ id: string; name: string; reviewCount: number }>;
}

export interface AdminCriticsSummary {
  pendingApps: number;
  pendingLinks: number;
  pendingQueue: number;
  activeKeys: number;
}

export function AdminCriticsPanel({
  onSummaryChange,
}: {
  onSummaryChange?: (summary: AdminCriticsSummary) => void;
} = {}) {
  const [subTab, setSubTab] = useState<"applications" | "publications" | "api" | "queue">("applications");
  const [queueFilter, setQueueFilter] = useState("");
  const [applications, setApplications] = useState<AdminCriticApplication[]>([]);
  const [approvedCritics, setApprovedCritics] = useState<ApprovedCriticItem[]>([]);
  const [publications, setPublications] = useState<AdminPublicationItem[]>([]);
  const [pubName, setPubName] = useState("");
  const [pubWebsite, setPubWebsite] = useState("");
  const [pubLogo, setPubLogo] = useState("");
  const [pubBio, setPubBio] = useState("");
  const [pubContributors, setPubContributors] = useState<string[]>([]);
  const [savingPub, setSavingPub] = useState(false);
  const [pendingImports, setPendingImports] = useState<PendingCriticTitleItem[]>([]);
  const [apiKeys, setApiKeys] = useState<AdminCriticApiKeyItem[]>([]);
  const [recentApiSubmissions, setRecentApiSubmissions] = useState<AdminCriticApiSubmissionItem[]>([]);
  const [apiDailyWriteLimit, setApiDailyWriteLimit] = useState(200);
  const [newKeyUserId, setNewKeyUserId] = useState("");
  const [newKeyLabel, setNewKeyLabel] = useState("Production Studio");
  const [newlyIssuedKey, setNewlyIssuedKey] = useState<{
    rawKey: string;
    criticName: string;
    label: string;
    mode: "DRY_RUN_ONLY" | "LIVE";
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [issuingKey, setIssuingKey] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [syncingQueue, setSyncingQueue] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingLinksUserId, setEditingLinksUserId] = useState<string | null>(null);
  const [linksDraft, setLinksDraft] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadCritics = useCallback(async () => {
    setLoading(true);
    try {
      const [criticsRes, queueRes, apiKeysRes, pubsRes] = await Promise.all([
        fetch("/api/admin/critics", { cache: "no-store" }),
        fetch("/api/admin/critic-imports", { cache: "no-store" }),
        fetch("/api/admin/critics/api-keys", { cache: "no-store" }),
        fetch("/api/admin/publications", { cache: "no-store" }),
      ]);
      if (criticsRes.ok) {
        const data = await criticsRes.json();
        setApplications(data.applications ?? []);
        const criticsList: ApprovedCriticItem[] = data.approvedCritics ?? [];
        setApprovedCritics(criticsList);
        setNewKeyUserId((prev) => prev || criticsList[0]?.userId || "");
      }
      if (queueRes.ok) {
        const qData = await queueRes.json();
        setPendingImports(qData.items ?? []);
      }
      if (apiKeysRes.ok) {
        const kData = await apiKeysRes.json();
        setApiKeys(kData.keys ?? []);
        setRecentApiSubmissions(kData.recentSubmissions ?? []);
        if (typeof kData.dailyWriteLimit === "number") {
          setApiDailyWriteLimit(kData.dailyWriteLimit);
        }
      }
      if (pubsRes.ok) {
        const pData = await pubsRes.json();
        setPublications(pData.publications ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSavePublication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pubName.trim()) return;
    setSavingPub(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/publications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: pubName.trim(),
          websiteUrl: pubWebsite.trim() || null,
          logoUrl: pubLogo.trim() || null,
          bio: pubBio.trim() || null,
          contributorIds: pubContributors,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save publication hub.");
        return;
      }
      setFeedback(
        `Saved Publication Hub "${data.publication.name}" (/publication/${data.publication.slug}).`
      );
      setPubName("");
      setPubWebsite("");
      setPubLogo("");
      setPubBio("");
      setPubContributors([]);
      await loadCritics();
    } catch {
      setError("Network error while saving publication.");
    } finally {
      setSavingPub(false);
    }
  };

  const handleDeletePublication = async (id: string, name: string) => {
    if (!window.confirm(`Remove custom Publication Hub config for "${name}"? Critics and reviews are NOT deleted.`)) {
      return;
    }
    setBusyId(`pub-${id}`);
    setError(null);
    try {
      const res = await fetch("/api/admin/publications", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (res.ok) {
        setFeedback(`Removed custom hub settings for "${name}".`);
        await loadCritics();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleGenerateApiKey = async () => {
    if (!newKeyUserId) return;
    setIssuingKey(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/critics/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: newKeyUserId,
          label: newKeyLabel.trim() || "Production Studio",
          mode: "DRY_RUN_ONLY",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to generate API key.");
        return;
      }
      setNewlyIssuedKey({
        rawKey: data.rawKey,
        criticName: data.key.criticName,
        label: data.key.label,
        mode: data.key.mode,
      });
      setCopiedKey(false);
      setFeedback(
        `Issued sandbox (DRY_RUN_ONLY) API key for ${data.key.criticName}. Copy it now — it will not be shown again.`
      );
      await loadCritics();
    } catch {
      setError("Network error while generating API key.");
    } finally {
      setIssuingKey(false);
    }
  };

  const handleApiKeyAction = async (
    id: string,
    action: "SET_LIVE" | "SET_DRY_RUN" | "REVOKE"
  ) => {
    if (
      action === "REVOKE" &&
      !window.confirm("Revoke this API key immediately? Requests using it will fail instantly.")
    ) {
      return;
    }
    if (
      action === "SET_LIVE" &&
      !window.confirm("Switch this API key to LIVE mode? It will be allowed to publish Approved Critic verdicts directly to production.")
    ) {
      return;
    }
    setBusyId(`apikey-${id}`);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/critics/api-keys", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update API key.");
        return;
      }
      setFeedback(
        action === "REVOKE"
          ? "API key revoked immediately."
          : action === "SET_LIVE"
            ? "API key switched to LIVE mode."
            : "API key switched back to DRY_RUN_ONLY sandbox mode."
      );
      await loadCritics();
    } catch {
      setError("Network error while updating API key.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDismissPendingImport = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch("/api/admin/critic-imports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action: "DISMISS" }),
      });
      if (res.ok) {
        setPendingImports((prev) => prev.filter((item) => item.id !== id));
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleReconcileQueue = async () => {
    setSyncingQueue(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/critic-imports", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to sync queued critic reviews.");
        return;
      }
      setFeedback(
        data.attachedTotal > 0
          ? `Attached ${data.attachedTotal} queued critic review${data.attachedTotal === 1 ? "" : "s"} to matching catalog titles!`
          : "Checked catalog — no queued titles matched newly added entries yet."
      );
      await loadCritics();
    } catch {
      setError("Network error while syncing critic queue.");
    } finally {
      setSyncingQueue(false);
    }
  };

  useEffect(() => {
    loadCritics();
  }, [loadCritics]);

  const handleAction = async (
    appId: string,
    action: "APPROVE" | "DECLINE" | "REVOKE"
  ) => {
    setBusyId(appId);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/critics/${appId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update critic application.");
        return;
      }
      setFeedback(
        action === "APPROVE"
          ? `Approved! Critic badge enabled, email sent, and ${data.recalculatedTitles ?? 0} title scores recalculated.`
          : action === "DECLINE"
            ? "Application declined and notification email sent."
            : `Critic status revoked and ${data.recalculatedTitles ?? 0} title scores recalculated.`
      );
      await loadCritics();
    } catch {
      setError("Network error while updating application.");
    } finally {
      setBusyId(null);
    }
  };

  const handleLinkAction = async (
    userId: string,
    action: "APPROVE" | "DECLINE" | "UPDATE",
    links?: string
  ) => {
    setBusyId(`links-${userId}`);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/critics/links", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, action, ...(links !== undefined ? { links } : {}) }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update critic profile links.");
        return;
      }
      setEditingLinksUserId(null);
      setLinksDraft("");
      setFeedback(
        action === "APPROVE"
          ? "Profile links approved & published live (and synced with their Critic Importer)."
          : action === "DECLINE"
            ? "Pending link request declined."
            : "Critic public profile links updated."
      );
      await loadCritics();
    } catch {
      setError("Network error while updating critic profile links.");
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = applications.filter((a) => a.status === "PENDING").length;
  const pendingLinksCount = approvedCritics.filter((c) => c.hasPendingLinks).length;
  const activeApiKeysCount = apiKeys.filter((k) => !k.revokedAt).length;

  useEffect(() => {
    if (!loading && onSummaryChange) {
      onSummaryChange({
        pendingApps: pendingCount,
        pendingLinks: pendingLinksCount,
        pendingQueue: pendingImports.length,
        activeKeys: activeApiKeysCount,
      });
    }
  }, [
    loading,
    onSummaryChange,
    pendingCount,
    pendingLinksCount,
    pendingImports.length,
    activeApiKeysCount,
  ]);

  const filteredPendingImports = queueFilter.trim()
    ? pendingImports.filter((item) => {
        const q = queueFilter.trim().toLowerCase();
        return (
          item.extractedTitle.toLowerCase().includes(q) ||
          item.criticName.toLowerCase().includes(q) ||
          (item.imdbId ?? "").toLowerCase().includes(q) ||
          (item.tmdbId ? String(item.tmdbId).includes(q) : false)
        );
      })
    : pendingImports;

  return (
    <section className="rounded-2xl border border-purple-400/25 bg-gradient-to-br from-[#151226] via-[#10131d] to-[#0d1019] p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
            <Star className="h-5 w-5 fill-purple-400 text-purple-300" />
            Critics, Publish API &amp; Queue
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            {approvedCritics.length} active{" "}
            {approvedCritics.length === 1 ? "critic" : "critics"} ·{" "}
            {activeApiKeysCount} active API{" "}
            {activeApiKeysCount === 1 ? "key" : "keys"} ·{" "}
            {pendingImports.length} queued title
            {pendingImports.length === 1 ? "" : "s"}
          </p>
        </div>

        <button
          type="button"
          onClick={loadCritics}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:bg-white/10 transition cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Sub-Tabs inside Critics & API */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
        <button
          type="button"
          onClick={() => setSubTab("applications")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
            subTab === "applications"
              ? "bg-purple-500/25 border border-purple-400/50 text-white"
              : "border border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white hover:bg-white/[0.07]"
          }`}
        >
          <Link2 className="h-3.5 w-3.5 text-purple-300" />
          Applications &amp; Links
          {(pendingCount + pendingLinksCount) > 0 && (
            <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-black tabular-nums">
              {pendingCount + pendingLinksCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setSubTab("publications")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
            subTab === "publications"
              ? "bg-emerald-500/20 border border-emerald-400/50 text-white"
              : "border border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white hover:bg-white/[0.07]"
          }`}
        >
          <Building2 className="h-3.5 w-3.5 text-emerald-300" />
          Publications
          <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-zinc-200 tabular-nums">
            {publications.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab("api")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
            subTab === "api"
              ? "bg-sky-500/20 border border-sky-400/50 text-white"
              : "border border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white hover:bg-white/[0.07]"
          }`}
        >
          <KeyRound className="h-3.5 w-3.5 text-sky-300" />
          Publish API Keys
          <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-zinc-200 tabular-nums">
            {activeApiKeysCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab("queue")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
            subTab === "queue"
              ? "bg-amber-500/20 border border-amber-400/50 text-white"
              : "border border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white hover:bg-white/[0.07]"
          }`}
        >
          <Clock className="h-3.5 w-3.5 text-amber-300" />
          Pending Queue
          {pendingImports.length > 0 && (
            <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 tabular-nums">
              {pendingImports.length}
            </span>
          )}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {feedback}
        </div>
      )}

      {loading ? (
        <div className="py-6 flex justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-purple-400" />
        </div>
      ) : subTab === "applications" ? (
        <div className="space-y-5">
          {applications.length === 0 ? (
            <p className="text-xs text-zinc-500">
              No critic applications yet. Verified members can apply from their
              Account Settings page (<code>/account#critic-apply</code>).
            </p>
          ) : (
            <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
          {applications.map((app) => {
            const links = app.portfolioLinks
              .split(/[\n,]+/)
              .map((l) => l.trim())
              .filter(Boolean);
            return (
              <div
                key={app.id}
                className="rounded-xl border border-white/10 bg-[#08090d] p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/member/${app.userId}`}
                        className="text-sm font-extrabold text-white hover:text-yellow-300 transition"
                      >
                        {app.userName}
                      </Link>
                      <span className="rounded-full border border-purple-400/35 bg-purple-500/15 px-2 py-0.5 text-[10px] font-bold text-purple-200">
                        {app.publicationName}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          app.status === "PENDING"
                            ? "bg-amber-400/15 text-amber-300 border border-amber-400/35"
                            : app.status === "APPROVED"
                              ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/35"
                              : "bg-rose-500/15 text-rose-300 border border-rose-500/35"
                        }`}
                      >
                        {app.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      {app.userEmail} · {app.userReviewCount} reviews on
                      theCineMontage
                      {app.existingPlatforms
                        ? ` · Existing: ${app.existingPlatforms}`
                        : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {app.status !== "APPROVED" && (
                      <button
                        type="button"
                        disabled={busyId === app.id}
                        onClick={() => handleAction(app.id, "APPROVE")}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-black text-white hover:bg-emerald-500 disabled:opacity-50 transition cursor-pointer"
                      >
                        {busyId === app.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3 w-3" />
                        )}
                        Approve Critic
                      </button>
                    )}

                    {app.status === "PENDING" && (
                      <button
                        type="button"
                        disabled={busyId === app.id}
                        onClick={() => handleAction(app.id, "DECLINE")}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500/25 disabled:opacity-50 transition cursor-pointer"
                      >
                        <XCircle className="h-3 w-3" />
                        Decline
                      </button>
                    )}

                    {app.status === "APPROVED" && (
                      <button
                        type="button"
                        disabled={busyId === app.id}
                        onClick={() => handleAction(app.id, "REVOKE")}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 transition cursor-pointer"
                      >
                        Revoke Critic
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-xs text-zinc-300 leading-relaxed">{app.bio}</p>

                {links.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {links.map((rawLink, idx) => {
                      const href = /^https?:\/\//i.test(rawLink)
                        ? rawLink
                        : `https://${rawLink}`;
                      return (
                        <a
                          key={idx}
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-sky-300 hover:border-sky-400/50 transition max-w-full truncate"
                        >
                          <ExternalLink className="h-3 w-3 shrink-0" />
                          <span className="truncate">{rawLink}</span>
                        </a>
                      );
                    })}
                    {(app.verifiedImportDomains ?? []).length > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/12 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
                        <ShieldCheck className="h-3 w-3 shrink-0" />
                        Importer Lock: {(app.verifiedImportDomains ?? []).join(", ")}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10px] font-semibold text-zinc-500">
                        No personal import domain (shared/press sites blocked)
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
            </div>
          )}

          {/* Approved Critics — Public Profile Links & Bio Management */}
          {approvedCritics.length > 0 && (
            <div className="pt-4 border-t border-white/10 space-y-3">
          <div>
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <Link2 className="h-4 w-4 text-purple-300" />
              Approved Critics — Public Links &amp; Bio ({approvedCritics.length})
            </h3>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Approve or decline critic-submitted profile links (website, YouTube, podcast, socials) or edit any critic&apos;s public links directly. Third-party rating sites (IMDb/Letterboxd/RT) are automatically excluded from public display.
            </p>
          </div>

          <div className="space-y-2.5">
            {approvedCritics.map((critic) => {
              const isEditing = editingLinksUserId === critic.userId;
              const isBusy = busyId === `links-${critic.userId}`;
              return (
                <div
                  key={critic.userId}
                  className={`rounded-xl border p-3.5 space-y-2.5 ${
                    critic.hasPendingLinks
                      ? "border-amber-400/45 bg-amber-500/[0.06]"
                      : "border-white/10 bg-[#08090d]"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/member/${critic.userId}`}
                          className="text-xs font-extrabold text-white hover:text-yellow-300 transition"
                        >
                          {critic.name}
                        </Link>
                        {critic.publication && (
                          <span className="rounded-full border border-purple-400/30 bg-purple-500/12 px-2 py-0.5 text-[10px] font-bold text-purple-200">
                            {critic.publication}
                          </span>
                        )}
                        {critic.hasPendingLinks && (
                          <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-black">
                            Links Pending Approval
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        {critic.email} · {critic.reviewCount} verdicts
                      </p>
                      {critic.criticBio && (
                        <p className="text-[11px] text-zinc-300 mt-1 line-clamp-2">
                          Bio: {critic.criticBio}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (isEditing) {
                          setEditingLinksUserId(null);
                          setLinksDraft("");
                        } else {
                          setEditingLinksUserId(critic.userId);
                          const seed = critic.hasPendingLinks
                            ? critic.pendingLinks.map((l) => l.url)
                            : critic.liveLinks.map((l) => l.url);
                          setLinksDraft(seed.join("\n"));
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-bold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-300 transition cursor-pointer shrink-0"
                    >
                      <Pencil className="h-3 w-3" />
                      {isEditing ? "Close" : "Edit Links"}
                    </button>
                  </div>

                  {/* Current Live Links */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 mr-1">
                      Live:
                    </span>
                    {critic.liveLinks.length > 0 ? (
                      critic.liveLinks.map((link) => (
                        <a
                          key={link.url}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/20 transition"
                        >
                          {link.label}
                          <ExternalLink className="h-2.5 w-2.5 opacity-80" />
                        </a>
                      ))
                    ) : (
                      <span className="text-[11px] text-zinc-500">
                        No public links yet
                      </span>
                    )}
                  </div>

                  {/* Pending Link Approval Box */}
                  {critic.hasPendingLinks && !isEditing && (
                    <div className="rounded-lg border border-amber-400/35 bg-black/35 p-3 space-y-2">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                        Requested Links to Verify
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {critic.pendingLinks.map((link) => (
                          <a
                            key={link.url}
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/20 transition"
                          >
                            <ExternalLink className="h-3 w-3 shrink-0" />
                            <span>{link.url}</span>
                          </a>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleLinkAction(critic.userId, "APPROVE")}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-black text-white hover:bg-emerald-500 disabled:opacity-50 transition cursor-pointer"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3 w-3" />
                          )}
                          Approve &amp; Publish
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleLinkAction(critic.userId, "DECLINE")}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500/25 disabled:opacity-50 transition cursor-pointer"
                        >
                          <XCircle className="h-3 w-3" />
                          Decline
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Inline Direct Link Editor */}
                  {isEditing && (
                    <div className="rounded-lg border border-white/10 bg-[#10131d] p-3 space-y-2">
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                        Public Links (1 URL per line, up to 6 — competitors auto-filtered)
                      </label>
                      <textarea
                        value={linksDraft}
                        onChange={(e) => setLinksDraft(e.target.value)}
                        rows={3}
                        placeholder={"https://thecosmiccircus.com\nhttps://youtube.com/@thecosmiccircus"}
                        className="w-full rounded-lg border border-white/10 bg-[#08090d] px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleLinkAction(critic.userId, "UPDATE", linksDraft)
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-yellow-400 px-3 py-1.5 text-[11px] font-black text-black hover:bg-yellow-300 disabled:opacity-50 transition cursor-pointer"
                        >
                          {isBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                          Save Live Links
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLinksUserId(null);
                            setLinksDraft("");
                          }}
                          className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-zinc-300 hover:text-white transition cursor-pointer"
                        >
                          Cancel
                        </button>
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
      ) : subTab === "publications" ? (
        /* Dedicated Publication Hubs Manager */
        <div className="space-y-5">
          <form
            onSubmit={handleSavePublication}
            className="rounded-xl border border-white/10 bg-[#08090d] p-4 space-y-3"
          >
            <div>
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                <Building2 className="h-4 w-4 text-emerald-300" />
                Create / Edit Publication Hub
              </h3>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Configure a dedicated <code>/publication/slug</code> page with official logo, bio, followed homepage link, and linked Approved Critics.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                  Publication Name *
                </label>
                <input
                  type="text"
                  required
                  value={pubName}
                  onChange={(e) => setPubName(e.target.value)}
                  placeholder="Asian Movie Pulse"
                  className="w-full rounded-lg border border-white/15 bg-[#10131d] px-2.5 py-2 text-xs text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                  Official Website URL
                </label>
                <input
                  type="text"
                  value={pubWebsite}
                  onChange={(e) => setPubWebsite(e.target.value)}
                  placeholder="https://asianmoviepulse.com"
                  className="w-full rounded-lg border border-white/15 bg-[#10131d] px-2.5 py-2 text-xs text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                  Logo URL (optional)
                </label>
                <input
                  type="text"
                  value={pubLogo}
                  onChange={(e) => setPubLogo(e.target.value)}
                  placeholder="https://.../logo.png"
                  className="w-full rounded-lg border border-white/15 bg-[#10131d] px-2.5 py-2 text-xs text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                Short Editorial Bio (optional)
              </label>
              <textarea
                rows={2}
                value={pubBio}
                onChange={(e) => setPubBio(e.target.value)}
                placeholder="Independent Asian cinema criticism, festival coverage, and interviews..."
                className="w-full rounded-lg border border-white/15 bg-[#10131d] px-2.5 py-2 text-xs text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
              />
            </div>

            {approvedCritics.length > 0 && (
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                  Linked Approved Contributors ({pubContributors.length} selected)
                </label>
                <div className="flex flex-wrap gap-2">
                  {approvedCritics.map((c) => {
                    const checked = pubContributors.includes(c.userId);
                    return (
                      <label
                        key={c.userId}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold cursor-pointer transition ${
                          checked
                            ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
                            : "border-white/10 bg-[#10131d] text-zinc-300 hover:border-white/25"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setPubContributors((prev) =>
                              checked
                                ? prev.filter((id) => id !== c.userId)
                                : [...prev, c.userId]
                            )
                          }
                          className="accent-emerald-400"
                        />
                        {c.name}
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={savingPub || !pubName.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-black text-black hover:bg-emerald-400 disabled:opacity-50 transition cursor-pointer"
              >
                {savingPub ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                Save Publication Hub
              </button>
              {pubName && (
                <button
                  type="button"
                  onClick={() => {
                    setPubName("");
                    setPubWebsite("");
                    setPubLogo("");
                    setPubBio("");
                    setPubContributors([]);
                  }}
                  className="rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-zinc-300 hover:text-white cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </form>

          <div className="space-y-2.5">
            {publications.length === 0 ? (
              <p className="text-xs text-zinc-500">
                No publications yet.
              </p>
            ) : (
              publications.map((pub) => (
                <div
                  key={pub.slug}
                  className="rounded-xl border border-white/10 bg-[#08090d] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold text-white">
                        {pub.name}
                      </span>
                      <code className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-zinc-300">
                        /publication/{pub.slug}
                      </code>
                      {pub.isConfigured ? (
                        <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          Custom Hub
                        </span>
                      ) : (
                        <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-zinc-400">
                          Auto-Generated
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-400">
                      {pub.contributorCount} contributor{pub.contributorCount === 1 ? "" : "s"} ·{" "}
                      {pub.reviewCount.toLocaleString()} verdicts
                      {pub.contributors.length > 0
                        ? ` (${pub.contributors.map((c) => c.name).join(", ")})`
                        : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Link
                      href={`/publication/${pub.slug}`}
                      target="_blank"
                      className="inline-flex items-center gap-1 rounded-lg border border-purple-400/35 bg-purple-500/12 px-2.5 py-1.5 text-[11px] font-bold text-purple-200 hover:bg-purple-500/22 transition"
                    >
                      Open Hub
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setPubName(pub.name);
                        setPubWebsite(pub.websiteUrl ?? "");
                        setPubLogo(pub.logoUrl ?? "");
                        setPubBio(pub.bio ?? "");
                        setPubContributors(pub.contributors.map((c) => c.id));
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-300 transition cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </button>
                    {pub.id && (
                      <button
                        type="button"
                        disabled={busyId === `pub-${pub.id}`}
                        onClick={() => handleDeletePublication(pub.id!, pub.name)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 transition cursor-pointer"
                        title="Remove custom hub settings"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : subTab === "api" ? (
        /* Critic Publish API v1 — Key Management & Audit Log */
        approvedCritics.length === 0 ? (
          <p className="text-xs text-zinc-500">
            Approve at least one critic before issuing Critic Publish API keys.
          </p>
        ) : (
          <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-sky-300" />
                Critic Publish API v1 Keys ({apiKeys.filter((k) => !k.revokedAt).length} active)
              </h3>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Issue revocable Bearer keys for external critic studios. Every new key starts in{" "}
                <strong className="text-amber-300">DRY_RUN_ONLY</strong> sandbox mode (zero DB writes) until you flip it to{" "}
                <strong className="text-emerald-300">LIVE</strong>. Rate-limited to 30 req/min &amp; {apiDailyWriteLimit} writes/day.
              </p>
            </div>
          </div>

          {/* Issue New Key Form */}
          <div className="rounded-xl border border-white/10 bg-[#08090d] p-3.5 flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
            <div className="flex-1 min-w-0">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                Approved Critic
              </label>
              <select
                value={newKeyUserId}
                onChange={(e) => setNewKeyUserId(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#10131d] px-2.5 py-2 text-xs text-white focus:border-yellow-400 focus:outline-none"
              >
                {approvedCritics.map((c) => (
                  <option key={c.userId} value={c.userId}>
                    {c.name}
                    {c.publication ? ` (${c.publication})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:w-52">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                Key Label
              </label>
              <input
                type="text"
                value={newKeyLabel}
                onChange={(e) => setNewKeyLabel(e.target.value)}
                placeholder="Production Studio"
                maxLength={80}
                className="w-full rounded-lg border border-white/15 bg-[#10131d] px-2.5 py-2 text-xs text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
              />
            </div>
            <button
              type="button"
              disabled={issuingKey || !newKeyUserId}
              onClick={handleGenerateApiKey}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-black text-black hover:bg-sky-400 disabled:opacity-50 transition cursor-pointer shrink-0"
            >
              {issuingKey ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              Generate Sandbox Key
            </button>
          </div>

          {/* One-Time Key Display Banner */}
          {newlyIssuedKey && (
            <div className="rounded-xl border border-amber-400/50 bg-amber-500/10 p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-amber-200">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  Copy this API key now — it is hashed in PostgreSQL and cannot be viewed again!
                </div>
                <button
                  type="button"
                  onClick={() => setNewlyIssuedKey(null)}
                  className="text-[11px] font-bold text-zinc-400 hover:text-white cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
              <p className="text-[11px] text-amber-100/80">
                Issued to <strong>{newlyIssuedKey.criticName}</strong> ({newlyIssuedKey.label}) in{" "}
                <strong>{newlyIssuedKey.mode}</strong> mode:
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 overflow-x-auto rounded-lg border border-amber-400/35 bg-black/60 px-3 py-2 text-xs font-mono text-amber-200 select-all">
                  {newlyIssuedKey.rawKey}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(newlyIssuedKey.rawKey);
                    setCopiedKey(true);
                    setTimeout(() => setCopiedKey(false), 2000);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-2 text-xs font-black text-black hover:bg-amber-300 transition cursor-pointer shrink-0"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copiedKey ? "Copied!" : "Copy Key"}
                </button>
              </div>
            </div>
          )}

          {/* Issued Keys List */}
          {apiKeys.length > 0 && (
            <div className="space-y-2">
              {apiKeys.map((k) => {
                const isBusy = busyId === `apikey-${k.id}`;
                const isRevoked = Boolean(k.revokedAt);
                return (
                  <div
                    key={k.id}
                    className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                      isRevoked
                        ? "border-white/5 bg-black/30 opacity-60"
                        : k.mode === "LIVE"
                          ? "border-emerald-400/30 bg-[#08090d]"
                          : "border-amber-400/25 bg-[#08090d]"
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-extrabold text-white">
                          {k.criticName}
                        </span>
                        {k.criticPublication && (
                          <span className="text-[11px] text-zinc-400">
                            ({k.criticPublication})
                          </span>
                        )}
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-mono text-zinc-200">
                          {k.keyPrefix}…
                        </span>
                        <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-300">
                          {k.label}
                        </span>
                        {isRevoked ? (
                          <span className="rounded-full border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[10px] font-extrabold text-rose-300">
                            REVOKED
                          </span>
                        ) : k.mode === "LIVE" ? (
                          <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-300">
                            LIVE
                          </span>
                        ) : (
                          <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-extrabold text-amber-200">
                            DRY_RUN_ONLY
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-400">
                        Today: {k.todayWrites}/{apiDailyWriteLimit} writes · Total: {k.totalSubmissions} ·{" "}
                        {k.lastUsedAt
                          ? `Last used ${new Date(k.lastUsedAt).toLocaleString()}`
                          : "Never used yet"}
                      </p>
                    </div>

                    {!isRevoked && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        {k.mode === "DRY_RUN_ONLY" ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleApiKeyAction(k.id, "SET_LIVE")}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-black text-white hover:bg-emerald-500 disabled:opacity-50 transition cursor-pointer"
                          >
                            {isBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                            Switch to LIVE
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleApiKeyAction(k.id, "SET_DRY_RUN")}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50 transition cursor-pointer"
                          >
                            Back to Sandbox
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleApiKeyAction(k.id, "REVOKE")}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 transition cursor-pointer"
                        >
                          <XCircle className="h-3 w-3" />
                          Revoke
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Recent API Submissions Audit Log */}
          {recentApiSubmissions.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-400">
                Recent Live API Submissions ({recentApiSubmissions.length})
              </p>
              <div className="space-y-1.5 max-h-[220px] overflow-y-auto pr-1">
                {recentApiSubmissions.map((sub) => (
                  <div
                    key={sub.id}
                    className="rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-black uppercase ${
                          sub.status === "PUBLISHED"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : sub.status === "QUEUED"
                              ? "bg-sky-500/20 text-sky-300"
                              : sub.status === "NEEDS_VERIFICATION"
                                ? "bg-amber-500/20 text-amber-200"
                                : "bg-white/10 text-zinc-300"
                        }`}
                      >
                        {sub.status}
                      </span>
                      {sub.titleSlug ? (
                        <Link
                          href={`/title/${sub.titleSlug}`}
                          className="font-bold text-white hover:text-yellow-300 transition truncate"
                        >
                          {sub.matchedTitle || sub.rawTitle}
                        </Link>
                      ) : (
                        <span className="font-bold text-white truncate">
                          {sub.rawTitle}
                        </span>
                      )}
                      <span className="text-purple-200 font-bold">
                        {formatScore(sub.score)}/5
                      </span>
                      {sub.imdbId && (
                        <span className="font-mono text-[10px] text-zinc-400">
                          {sub.imdbId}
                        </span>
                      )}
                      {sub.tmdbId && (
                        <span className="font-mono text-[10px] text-zinc-400">
                          TMDB:{sub.tmdbId}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-zinc-500 shrink-0">
                      {sub.criticName} · {new Date(sub.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        )
      ) : (
        /* Pending Critic Title Requests Queue */
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                <Clock className="h-4 w-4 text-amber-300" />
                Pending Critic Title Requests ({filteredPendingImports.length}
                {queueFilter.trim() ? ` of ${pendingImports.length}` : ""})
              </h3>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Movies &amp; TV series that Approved Critics already reviewed on their own site, waiting to be added to our catalog. Once you add any title in Admin Studio, its waiting critic review &amp; score attach automatically.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {pendingImports.length > 0 && (
                <input
                  type="text"
                  value={queueFilter}
                  onChange={(e) => setQueueFilter(e.target.value)}
                  placeholder="Filter queue (title, critic, tt...)"
                  className="w-56 rounded-xl border border-white/15 bg-[#08090d] px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
                />
              )}
              {pendingImports.length > 0 && (
                <button
                  type="button"
                  disabled={syncingQueue}
                  onClick={handleReconcileQueue}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-400/15 px-3 py-1.5 text-[11px] font-extrabold text-amber-200 hover:bg-amber-400/25 disabled:opacity-50 transition cursor-pointer"
                >
                  {syncingQueue ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  Attach Matching Now
                </button>
              )}
            </div>
          </div>

          {filteredPendingImports.length === 0 ? (
            <p className="text-xs text-zinc-500">
              {pendingImports.length === 0
                ? "No missing critic-reviewed titles queued right now."
                : "No queued titles match your filter."}
            </p>
          ) : (
            <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
              {filteredPendingImports.map((item) => (
              <div
                key={item.id}
                className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 rounded-xl border border-white/10 bg-[#08090d] p-3.5"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-extrabold text-white">
                      {item.extractedTitle}
                    </span>
                    {item.releaseYear && (
                      <span className="text-[11px] text-zinc-400">
                        ({item.releaseYear})
                      </span>
                    )}
                    {item.mediaType && (
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-zinc-300">
                        {item.mediaType === "TV_SERIES" ? "TV" : "Movie"}
                      </span>
                    )}
                    {item.seasonNumber > 0 && (
                      <span className="rounded bg-yellow-400/15 px-1.5 py-0.5 text-[10px] font-bold text-yellow-300">
                        S{item.seasonNumber}
                      </span>
                    )}
                    {item.origin === "API" && (
                      <span className="rounded bg-sky-500/20 border border-sky-400/35 px-1.5 py-0.5 text-[10px] font-black text-sky-200">
                        API
                      </span>
                    )}
                    {item.imdbId && (
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-mono text-zinc-300">
                        {item.imdbId}
                      </span>
                    )}
                    {item.tmdbId && (
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-mono text-zinc-300">
                        TMDB:{item.tmdbId}
                      </span>
                    )}
                    {item.score !== null && (
                      <span className="rounded bg-purple-500/20 border border-purple-400/35 px-1.5 py-0.5 text-[10px] font-black text-purple-200">
                        {formatScore(item.score)} / 5
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    Queued by{" "}
                    <strong className="text-zinc-200">{item.criticName}</strong>
                    {item.criticPublication ? ` (${item.criticPublication})` : ""}
                    {item.originalRating ? ` · Original: ${item.originalRating}` : ""}
                  </p>
                  {item.excerpt && (
                    <p className="text-[11px] text-zinc-400 line-clamp-2">
                      {item.excerpt}
                    </p>
                  )}
                  {/^https?:\/\//i.test(item.sourceUrl) ? (
                    <a
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-300 hover:underline"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Source review
                    </a>
                  ) : item.origin === "API" ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/25 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-200">
                      Queued via Critic Publish API
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-semibold text-zinc-400">
                      Queued from CSV / Spreadsheet
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(item.extractedTitle);
                      setCopiedId(item.id);
                      setTimeout(() => setCopiedId(null), 1500);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-300 transition cursor-pointer"
                    title="Copy title name to search & add in Admin Studio"
                  >
                    <Copy className="h-3 w-3" />
                    {copiedId === item.id ? "Copied" : "Copy Title"}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => handleDismissPendingImport(item.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 transition cursor-pointer"
                  >
                    <XCircle className="h-3 w-3" />
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
          )}
        </div>
      )}
    </section>
  );
}
