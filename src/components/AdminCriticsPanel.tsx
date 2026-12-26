"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  Star,
  XCircle,
} from "lucide-react";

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
}

export function AdminCriticsPanel() {
  const [applications, setApplications] = useState<AdminCriticApplication[]>([]);
  const [approvedCritics, setApprovedCritics] = useState<ApprovedCriticItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadCritics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/critics", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setApplications(data.applications ?? []);
      setApprovedCritics(data.approvedCritics ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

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

  const pendingCount = applications.filter((a) => a.status === "PENDING").length;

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
                  <div className="flex flex-wrap gap-2 pt-1">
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
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
