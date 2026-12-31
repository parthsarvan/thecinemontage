"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, BarChart3, Loader2, Lock, ShieldCheck } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { AdminAnalyticsPanel } from "./AdminAnalyticsPanel";

export function AdminMonitoringClient() {
  const { user, loading: authLoading, openAuthModal } = useAuth();

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center pt-24">
        <Loader2 className="h-7 w-7 animate-spin text-yellow-400" />
      </div>
    );
  }

  if (!user || user.role !== "ADMIN") {
    return (
      <div className="mx-auto max-w-md px-4 pt-36 pb-20 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-yellow-400/30 bg-yellow-400/10 text-yellow-400">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-black text-white">Admin Access Required</h1>
        <p className="text-sm text-zinc-400">
          Admin Monitoring is restricted to theCineMontage Founder accounts.
        </p>
        {!user && (
          <button
            type="button"
            onClick={() => openAuthModal("login")}
            className="rounded-full bg-yellow-400 px-6 py-2.5 text-sm font-black text-black hover:bg-yellow-300 transition cursor-pointer"
          >
            Sign In
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-24 md:pt-32 pb-20 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-sky-300">
            <BarChart3 className="h-3.5 w-3.5" />
            Private Founder Monitoring
          </span>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-white">
            Admin Monitoring
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Live account breakdown (verified, non-verified, critics), cookieless site &amp; iOS traffic flow, and platform health.
          </p>
        </div>

        <Link
          href="/admin"
          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-white hover:border-yellow-400/50 hover:text-yellow-300 transition self-start sm:self-auto"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <ShieldCheck className="h-3.5 w-3.5 text-yellow-400" />
          Back to Admin Studio
        </Link>
      </div>

      <AdminAnalyticsPanel />
    </div>
  );
}
