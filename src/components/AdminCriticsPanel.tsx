"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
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
  originalRating: string | null;
  score: number | null;
  excerpt: string | null;
  createdAt: string;
}

export function AdminCriticsPanel() {
  const [applications, setApplications] = useState<AdminCriticApplication[]>([]);
  const [approvedCritics, setApprovedCritics] = useState<ApprovedCriticItem[]>([]);
  const [pendingImports, setPendingImports] = useState<PendingCriticTitleItem[]>([]);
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
      const [criticsRes, queueRes] = await Promise.all([
        fetch("/api/admin/critics", { cache: "no-store" }),
        fetch("/api/admin/critic-imports", { cache: "no-store" }),
      ]);
      if (criticsRes.ok) {
        const data = await criticsRes.json();
        setApplications(data.applications ?? []);
        setApprovedCritics(data.approvedCritics ?? []);
      }
      if (queueRes.ok) {
        const qData = await queueRes.json();
        setPendingImports(qData.items ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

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

  return (
    <section className="rounded-2xl border border-purple-400/25 bg-gradient-to-br from-[#151226] via-[#10131d] to-[#0d1019] p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
            <Star className="h-5 w-5 fill-purple-400 text-purple-300" />
            Approved Critics &amp; Applications
            {pendingCount > 0 && (
              <span className="rounded-full bg-yellow-400 px-2.5 py-0.5 text-[11px] font-black text-black tabular-nums">
                {pendingCount} Pending
              </span>
            )}
            {pendingLinksCount > 0 && (
              <span className="rounded-full bg-amber-400/20 border border-amber-400/45 px-2.5 py-0.5 text-[11px] font-black text-amber-200 tabular-nums">
                {pendingLinksCount} Link {pendingLinksCount === 1 ? "Request" : "Requests"}
              </span>
            )}
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Merit-based, free Critics circle ({approvedCritics.length} active{" "}
            {approvedCritics.length === 1 ? "critic" : "critics"}). Approving
            automatically updates their badge, emails them via Resend, and
            separates their ratings into the Critics Score pillar.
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
      ) : applications.length === 0 ? (
        <p className="text-xs text-zinc-500">
          No critic applications yet. Verified members can apply from their
          Account Settings page (<code>/account#critic-apply</code>).
        </p>
      ) : (
        <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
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

      {/* Pending Critic Title Requests Queue (Titles Critics Reviewed That Aren't in Our DB Yet) */}
      <div className="pt-4 border-t border-white/10 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-300" />
              Pending Critic Title Requests ({pendingImports.length})
            </h3>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Movies &amp; TV series that Approved Critics already reviewed on their own site, waiting to be added to our catalog. Once you add any title in Admin Studio, its waiting critic review &amp; score attach automatically.
            </p>
          </div>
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

        {pendingImports.length === 0 ? (
          <p className="text-xs text-zinc-500">
            No missing critic-reviewed titles queued right now.
          </p>
        ) : (
          <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
            {pendingImports.map((item) => (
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
    </section>
  );
}
