"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  BadgeCheck,
  BarChart3,
  Bookmark,
  ExternalLink,
  Film,
  Globe2,
  Loader2,
  RefreshCw,
  Smartphone,
  Star,
  TrendingUp,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";

interface AnalyticsPayload {
  days: number;
  generatedAt: string;
  users: {
    total: number;
    approvedCritics: number;
    verifiedMembers: number;
    unverifiedMembers: number;
    admins: number;
    authBreakdown: {
      google: number;
      apple: number;
      emailPassword: number;
    };
    growth: {
      today: number;
      last7d: number;
      last30d: number;
    };
    dailySignups: Array<{ day: string; count: number }>;
    directory: Array<{
      id: string;
      name: string;
      email: string;
      role: string;
      status: "CRITIC" | "VERIFIED" | "UNVERIFIED";
      publication: string | null;
      authMethod: "Google" | "Apple" | "Email";
      reviewCount: number;
      watchlistCount: number;
      diaryCount: number;
      createdAt: string;
    }>;
  };
  engagement: {
    totalTitles: number;
    moviesCount: number;
    seriesCount: number;
    upcomingCount: number;
    foundersScoredCount: number;
    criticsOnlyCount: number;
    totalCriticReviews: number;
    totalRoomReviews: number;
    criticReviews7d: number;
    roomReviews7d: number;
    totalWatchlists: number;
    totalDiaryLogs: number;
    totalNotifyMe: number;
    totalFollows: number;
    iosDeviceTokens: number;
    pendingCriticApps: number;
    pendingCriticLinks: number;
    pendingCriticQueue: number;
  };
  traffic: {
    viewsToday: number;
    views7d: number;
    viewsPeriod: number;
    dailyViews: Array<{ day: string; views: number }>;
    topPages: Array<{ key: string; views: number }>;
    topTitles: Array<{
      slug: string;
      title: string;
      releaseYear: number | null;
      type: string | null;
      views: number;
    }>;
    topProfiles: Array<{
      id: string;
      name: string;
      isCritic: boolean;
      publication: string | null;
      views: number;
    }>;
    topCountries: Array<{ key: string; views: number }>;
    topReferrers: Array<{ key: string; views: number }>;
    deviceSplit: Array<{ key: string; views: number }>;
  };
}

const PAGE_LABELS: Record<string, string> = {
  "/": "Home",
  "/movies": "Movies",
  "/series": "TV Series",
  "/book-tickets": "Find Theater",
  "/critics": "Critics Directory",
  "/title/[slug]": "Title Pages",
  "/member/[id]": "Critic / Member Profiles",
  "/explore": "Explore / Search",
  "/why-cinemontage": "Why CineMontage",
  "/methodology": "Methodology & Charter",
  "/for-critics": "For Critics (Claim Page)",
  "/founder": "Founders Page",
  "/wrapped": "Wrapped",
  "/account": "Account Settings",
  "/privacy": "Privacy Policy",
  "/other": "Other Pages",
};

const COUNTRY_NAMES: Record<string, string> = {
  US: "United States",
  GB: "United Kingdom",
  IN: "India",
  CA: "Canada",
  AU: "Australia",
  IE: "Ireland",
  DE: "Germany",
  FR: "France",
  NL: "Netherlands",
  ES: "Spain",
  IT: "Italy",
  SG: "Singapore",
  AE: "UAE",
  JP: "Japan",
  KR: "South Korea",
  BR: "Brazil",
  MX: "Mexico",
  NZ: "New Zealand",
};

function formatShortDay(isoDay: string): string {
  const parts = isoDay.split("-");
  if (parts.length !== 3) return isoDay;
  const monthNames = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  const m = Number(parts[1]) - 1;
  return `${monthNames[m] ?? parts[1]} ${Number(parts[2])}`;
}

export function AdminAnalyticsPanel() {
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userFilter, setUserFilter] = useState<
    "ALL" | "CRITIC" | "VERIFIED" | "UNVERIFIED"
  >("ALL");

  const loadAnalytics = useCallback(async (rangeDays: 7 | 30 | 90) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/analytics?days=${rangeDays}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to load analytics.");
        return;
      }
      setData(json);
    } catch {
      setError("Network error while loading analytics.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics(days);
  }, [days, loadAnalytics]);

  const filteredDirectory = (data?.users.directory ?? []).filter((u) =>
    userFilter === "ALL" ? true : u.status === userFilter
  );

  const maxDailyViews = Math.max(
    1,
    ...(data?.traffic.dailyViews.map((d) => d.views) ?? [1])
  );
  const maxDailySignups = Math.max(
    1,
    ...(data?.users.dailySignups.map((d) => d.count) ?? [1])
  );

  return (
    <section className="rounded-2xl border border-yellow-400/25 bg-gradient-to-br from-[#141726] via-[#10131d] to-[#0d1019] p-5 sm:p-6 space-y-6">
      {/* Header + Range Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-yellow-400" />
            Founder Analytics &amp; Live Platform Flow
            <span className="rounded-full border border-emerald-400/35 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
              100% Cookieless
            </span>
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Real-time user accounts, critic growth, catalog health, and privacy-first site &amp; iOS traffic flow.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <div className="inline-flex rounded-xl border border-white/10 bg-[#08090d] p-0.5">
            {([7, 30, 90] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                  days === d
                    ? "bg-yellow-400 text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                {d}d
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => loadAnalytics(days)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:bg-white/10 transition cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="py-10 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-yellow-400" />
        </div>
      ) : data ? (
        <>
          {/* Row 1: User Account KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="rounded-xl border border-white/10 bg-[#08090d] p-4 space-y-1">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-yellow-400" />
                Total Accounts
              </p>
              <p className="text-2xl font-black text-white tabular-nums">
                {data.users.total.toLocaleString()}
              </p>
              <p className="text-[11px] text-emerald-300 font-semibold">
                +{data.users.growth.today} today · +{data.users.growth.last7d} (7d)
              </p>
            </div>

            <div className="rounded-xl border border-purple-400/30 bg-purple-500/[0.07] p-4 space-y-1">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-purple-200 flex items-center gap-1.5">
                <Star className="h-3.5 w-3.5 fill-purple-400 text-purple-300" />
                Approved Critics
              </p>
              <p className="text-2xl font-black text-white tabular-nums">
                {data.users.approvedCritics.toLocaleString()}
              </p>
              <p className="text-[11px] text-purple-200/80">
                {data.engagement.totalCriticReviews.toLocaleString()} live verdicts
              </p>
            </div>

            <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/[0.06] p-4 space-y-1">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-200 flex items-center gap-1.5">
                <BadgeCheck className="h-3.5 w-3.5 text-emerald-400" />
                Verified Members
              </p>
              <p className="text-2xl font-black text-white tabular-nums">
                {data.users.verifiedMembers.toLocaleString()}
              </p>
              <p className="text-[11px] text-zinc-400">
                Email-verified (non-critic)
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#08090d] p-4 space-y-1">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <UserX className="h-3.5 w-3.5 text-amber-300" />
                Non-Verified
              </p>
              <p className="text-2xl font-black text-white tabular-nums">
                {data.users.unverifiedMembers.toLocaleString()}
              </p>
              <p className="text-[11px] text-zinc-400">
                Standard accounts
              </p>
            </div>

            <div className="col-span-2 lg:col-span-1 rounded-xl border border-sky-400/25 bg-sky-500/[0.07] p-4 space-y-1">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-200 flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-sky-400" />
                Views ({days}d)
              </p>
              <p className="text-2xl font-black text-white tabular-nums">
                {data.traffic.viewsPeriod.toLocaleString()}
              </p>
              <p className="text-[11px] text-sky-200/80">
                {data.traffic.viewsToday.toLocaleString()} today · {data.traffic.views7d.toLocaleString()} (7d)
              </p>
            </div>
          </div>

          {/* Row 2: Compact Platform Health Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
            <div className="rounded-xl border border-white/8 bg-[#08090d] px-3.5 py-2.5">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-bold">Catalog</p>
              <p className="text-sm font-black text-white tabular-nums mt-0.5">
                {data.engagement.totalTitles.toLocaleString()}
              </p>
              <p className="text-[10px] text-zinc-400">
                {data.engagement.moviesCount}M · {data.engagement.seriesCount}TV · {data.engagement.criticsOnlyCount} Critics-Only
              </p>
            </div>
            <div className="rounded-xl border border-white/8 bg-[#08090d] px-3.5 py-2.5">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-bold">The Room</p>
              <p className="text-sm font-black text-white tabular-nums mt-0.5">
                {data.engagement.totalRoomReviews.toLocaleString()} reviews
              </p>
              <p className="text-[10px] text-zinc-400">
                +{data.engagement.roomReviews7d} in 7d
              </p>
            </div>
            <div className="rounded-xl border border-white/8 bg-[#08090d] px-3.5 py-2.5">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-bold">Sign-Up Method</p>
              <p className="text-sm font-black text-white tabular-nums mt-0.5">
                G {data.users.authBreakdown.google} ·  {data.users.authBreakdown.apple} · ✉ {data.users.authBreakdown.emailPassword}
              </p>
              <p className="text-[10px] text-zinc-400">Google · Apple · Email</p>
            </div>
            <div className="rounded-xl border border-white/8 bg-[#08090d] px-3.5 py-2.5">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-bold flex items-center gap-1">
                <Bookmark className="h-3 w-3 text-yellow-400" />
                Engagement
              </p>
              <p className="text-sm font-black text-white tabular-nums mt-0.5">
                {data.engagement.totalWatchlists} saved
              </p>
              <p className="text-[10px] text-zinc-400">
                {data.engagement.totalDiaryLogs} diary · {data.engagement.totalFollows} follows
              </p>
            </div>
            <div className="rounded-xl border border-white/8 bg-[#08090d] px-3.5 py-2.5">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-bold flex items-center gap-1">
                <Smartphone className="h-3 w-3 text-sky-400" />
                iOS Push Installs
              </p>
              <p className="text-sm font-black text-white tabular-nums mt-0.5">
                {data.engagement.iosDeviceTokens.toLocaleString()}
              </p>
              <p className="text-[10px] text-zinc-400">
                {data.engagement.totalNotifyMe} Notify-Me alerts
              </p>
            </div>
            <div className="rounded-xl border border-white/8 bg-[#08090d] px-3.5 py-2.5">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-bold">Admin Queues</p>
              <p className="text-sm font-black text-white tabular-nums mt-0.5">
                {data.engagement.pendingCriticQueue.toLocaleString()} titles
              </p>
              <p className="text-[10px] text-zinc-400">
                {data.engagement.pendingCriticApps} apps · {data.engagement.pendingCriticLinks} links
              </p>
            </div>
          </div>

          {/* Row 3: Daily Traffic & Daily Signups Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Daily Pageviews Bar Chart */}
            <div className="rounded-xl border border-white/10 bg-[#08090d] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold text-white flex items-center gap-1.5">
                  <TrendingUp className="h-3.5 w-3.5 text-sky-400" />
                  Daily Pageviews ({days}d)
                </h3>
                <span className="text-[11px] font-bold text-zinc-400 tabular-nums">
                  Total: {data.traffic.viewsPeriod.toLocaleString()}
                </span>
              </div>
              <div className="h-28 flex items-end gap-1 pt-2">
                {data.traffic.dailyViews.map((d) => {
                  const pct =
                    d.views > 0
                      ? Math.max(8, Math.round((d.views / maxDailyViews) * 100))
                      : 3;
                  return (
                    <div
                      key={d.day}
                      title={`${formatShortDay(d.day)}: ${d.views} views`}
                      className="flex-1 h-full flex items-end group"
                    >
                      <div
                        style={{ height: `${pct}%` }}
                        className={`w-full rounded-t-sm transition ${
                          d.views > 0
                            ? "bg-sky-400/80 group-hover:bg-yellow-400"
                            : "bg-white/8"
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-between text-[10px] text-zinc-500">
                <span>{formatShortDay(data.traffic.dailyViews[0]?.day ?? "")}</span>
                <span>Hover bars for daily counts</span>
                <span>{formatShortDay(data.traffic.dailyViews.at(-1)?.day ?? "")}</span>
              </div>
            </div>

            {/* Daily Account Signups Bar Chart */}
            <div className="rounded-xl border border-white/10 bg-[#08090d] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold text-white flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
                  Daily Account Signups ({days}d)
                </h3>
                <span className="text-[11px] font-bold text-zinc-400 tabular-nums">
                  30d: +{data.users.growth.last30d}
                </span>
              </div>
              <div className="h-28 flex items-end gap-1 pt-2">
                {data.users.dailySignups.map((d) => {
                  const pct =
                    d.count > 0
                      ? Math.max(10, Math.round((d.count / maxDailySignups) * 100))
                      : 3;
                  return (
                    <div
                      key={d.day}
                      title={`${formatShortDay(d.day)}: ${d.count} ${d.count === 1 ? "signup" : "signups"}`}
                      className="flex-1 h-full flex items-end group"
                    >
                      <div
                        style={{ height: `${pct}%` }}
                        className={`w-full rounded-t-sm transition ${
                          d.count > 0
                            ? "bg-emerald-400/80 group-hover:bg-yellow-400"
                            : "bg-white/8"
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-between text-[10px] text-zinc-500">
                <span>{formatShortDay(data.users.dailySignups[0]?.day ?? "")}</span>
                <span>Hover bars for daily signups</span>
                <span>{formatShortDay(data.users.dailySignups.at(-1)?.day ?? "")}</span>
              </div>
            </div>
          </div>

          {/* Row 4: Traffic Flow Breakdown (Pages, Countries, Referrers, Devices) */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Site Flow / Top Pages */}
            <div className="rounded-xl border border-white/10 bg-[#08090d] p-4 space-y-2.5">
              <h3 className="text-xs font-extrabold text-white">User Flow (Top Pages)</h3>
              {data.traffic.topPages.length === 0 ? (
                <p className="text-[11px] text-zinc-500">
                  Collecting live views — visit any page to see traffic flow here.
                </p>
              ) : (
                <div className="space-y-2">
                  {data.traffic.topPages.slice(0, 8).map((p) => {
                    const max = data.traffic.topPages[0]?.views || 1;
                    const pct = Math.max(6, Math.round((p.views / max) * 100));
                    return (
                      <div key={p.key} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] gap-2">
                          <span className="text-zinc-200 font-semibold truncate">
                            {PAGE_LABELS[p.key] ?? p.key}
                          </span>
                          <span className="text-zinc-400 font-bold tabular-nums shrink-0">
                            {p.views.toLocaleString()}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/8 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-yellow-400/80"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Top Countries */}
            <div className="rounded-xl border border-white/10 bg-[#08090d] p-4 space-y-2.5">
              <h3 className="text-xs font-extrabold text-white flex items-center gap-1.5">
                <Globe2 className="h-3.5 w-3.5 text-emerald-400" />
                Top Countries
              </h3>
              {data.traffic.topCountries.length === 0 ? (
                <p className="text-[11px] text-zinc-500">
                  Populates automatically via Cloudflare country headers in production.
                </p>
              ) : (
                <div className="space-y-2">
                  {data.traffic.topCountries.slice(0, 8).map((c) => {
                    const max = data.traffic.topCountries[0]?.views || 1;
                    const pct = Math.max(6, Math.round((c.views / max) * 100));
                    return (
                      <div key={c.key} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] gap-2">
                          <span className="text-zinc-200 font-semibold truncate">
                            {COUNTRY_NAMES[c.key] ?? c.key} ({c.key})
                          </span>
                          <span className="text-zinc-400 font-bold tabular-nums shrink-0">
                            {c.views.toLocaleString()}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/8 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-400/80"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Top Referrers */}
            <div className="rounded-xl border border-white/10 bg-[#08090d] p-4 space-y-2.5">
              <h3 className="text-xs font-extrabold text-white flex items-center gap-1.5">
                <ExternalLink className="h-3.5 w-3.5 text-purple-300" />
                Traffic Sources
              </h3>
              {data.traffic.topReferrers.length === 0 ? (
                <p className="text-[11px] text-zinc-500">
                  Shows Direct, Google, X, Instagram, and critic sites sending readers.
                </p>
              ) : (
                <div className="space-y-2">
                  {data.traffic.topReferrers.slice(0, 8).map((r) => {
                    const max = data.traffic.topReferrers[0]?.views || 1;
                    const pct = Math.max(6, Math.round((r.views / max) * 100));
                    return (
                      <div key={r.key} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] gap-2">
                          <span className="text-zinc-200 font-semibold truncate">
                            {r.key}
                          </span>
                          <span className="text-zinc-400 font-bold tabular-nums shrink-0">
                            {r.views.toLocaleString()}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/8 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-purple-400/80"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Platform / Device Split */}
            <div className="rounded-xl border border-white/10 bg-[#08090d] p-4 space-y-2.5">
              <h3 className="text-xs font-extrabold text-white flex items-center gap-1.5">
                <Smartphone className="h-3.5 w-3.5 text-sky-400" />
                Platform Split
              </h3>
              {data.traffic.deviceSplit.length === 0 ? (
                <p className="text-[11px] text-zinc-500">
                  Tracks Web Desktop, Web Mobile, Web Tablet, and iOS App views.
                </p>
              ) : (
                <div className="space-y-2">
                  {data.traffic.deviceSplit.map((d) => {
                    const total = data.traffic.deviceSplit.reduce(
                      (acc, cur) => acc + cur.views,
                      0
                    ) || 1;
                    const share = Math.round((d.views / total) * 100);
                    return (
                      <div key={d.key} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] gap-2">
                          <span className="text-zinc-200 font-semibold truncate">
                            {d.key}
                          </span>
                          <span className="text-zinc-400 font-bold tabular-nums shrink-0">
                            {d.views.toLocaleString()} ({share}%)
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/8 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-sky-400/80"
                            style={{ width: `${Math.max(6, share)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Row 5: Top Viewed Titles & Top Viewed Critic Profiles */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-white/10 bg-[#08090d] p-4 space-y-2.5">
              <h3 className="text-xs font-extrabold text-white flex items-center gap-1.5">
                <Film className="h-3.5 w-3.5 text-yellow-400" />
                Most Viewed Movies &amp; TV ({days}d)
              </h3>
              {data.traffic.topTitles.length === 0 ? (
                <p className="text-[11px] text-zinc-500">
                  No title page views recorded yet in this window.
                </p>
              ) : (
                <div className="divide-y divide-white/5">
                  {data.traffic.topTitles.slice(0, 8).map((t) => (
                    <div
                      key={t.slug}
                      className="flex items-center justify-between gap-2 py-1.5 text-xs"
                    >
                      <Link
                        href={`/title/${t.slug}`}
                        className="font-bold text-zinc-200 hover:text-yellow-300 transition truncate"
                      >
                        {t.title}
                        {t.releaseYear ? (
                          <span className="text-zinc-500 font-normal ml-1">
                            ({t.releaseYear})
                          </span>
                        ) : null}
                      </Link>
                      <span className="text-[11px] font-black text-yellow-300 tabular-nums shrink-0">
                        {t.views.toLocaleString()} views
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-white/10 bg-[#08090d] p-4 space-y-2.5">
              <h3 className="text-xs font-extrabold text-white flex items-center gap-1.5">
                <Star className="h-3.5 w-3.5 text-purple-300" />
                Most Viewed Critic &amp; Member Profiles ({days}d)
              </h3>
              {data.traffic.topProfiles.length === 0 ? (
                <p className="text-[11px] text-zinc-500">
                  No profile page views recorded yet in this window.
                </p>
              ) : (
                <div className="divide-y divide-white/5">
                  {data.traffic.topProfiles.slice(0, 8).map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 py-1.5 text-xs"
                    >
                      <Link
                        href={`/member/${p.id}`}
                        className="font-bold text-zinc-200 hover:text-yellow-300 transition truncate flex items-center gap-1.5"
                      >
                        <span className="truncate">{p.name}</span>
                        {p.isCritic && (
                          <span className="rounded-full bg-purple-500/20 border border-purple-400/35 px-1.5 py-0.5 text-[9px] font-extrabold text-purple-200 shrink-0">
                            Critic
                          </span>
                        )}
                      </Link>
                      <span className="text-[11px] font-black text-purple-200 tabular-nums shrink-0">
                        {p.views.toLocaleString()} views
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Row 6: Accounts Directory (Filter by All / Critics / Verified / Non-Verified) */}
          <div className="rounded-xl border border-white/10 bg-[#08090d] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold text-white flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-yellow-400" />
                Registered Accounts ({filteredDirectory.length})
              </h3>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "ALL", label: `All (${data.users.total})` },
                    { id: "CRITIC", label: `Critics (${data.users.approvedCritics})` },
                    { id: "VERIFIED", label: `Verified (${data.users.verifiedMembers})` },
                    { id: "UNVERIFIED", label: `Non-Verified (${data.users.unverifiedMembers})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setUserFilter(tab.id)}
                    className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold transition cursor-pointer ${
                      userFilter === tab.id
                        ? "bg-yellow-400 text-black"
                        : "border border-white/10 bg-white/5 text-zinc-300 hover:text-white"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[#08090d] text-[10px] uppercase tracking-wider text-zinc-500 border-b border-white/10">
                  <tr>
                    <th className="py-2 pr-3 font-bold">User</th>
                    <th className="py-2 px-2 font-bold">Status</th>
                    <th className="py-2 px-2 font-bold">Sign-Up</th>
                    <th className="py-2 px-2 font-bold text-right">Reviews</th>
                    <th className="py-2 px-2 font-bold text-right">Saved</th>
                    <th className="py-2 pl-2 font-bold text-right">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredDirectory.map((u) => (
                    <tr key={u.id} className="hover:bg-white/[0.03]">
                      <td className="py-2 pr-3">
                        <Link
                          href={`/member/${u.id}`}
                          className="font-bold text-white hover:text-yellow-300 transition block truncate max-w-[200px]"
                        >
                          {u.name}
                        </Link>
                        <span className="text-[10px] text-zinc-500 block truncate max-w-[220px]">
                          {u.email}
                        </span>
                      </td>
                      <td className="py-2 px-2">
                        {u.status === "CRITIC" ? (
                          <span className="inline-flex items-center rounded-full border border-purple-400/35 bg-purple-500/15 px-2 py-0.5 text-[10px] font-extrabold text-purple-200">
                            Critic
                          </span>
                        ) : u.status === "VERIFIED" ? (
                          <span className="inline-flex items-center rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-300">
                            Verified
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-bold text-zinc-400">
                            Non-Verified
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-2 text-[11px] text-zinc-400">
                        {u.authMethod}
                      </td>
                      <td className="py-2 px-2 text-right font-bold text-zinc-200 tabular-nums">
                        {u.reviewCount.toLocaleString()}
                      </td>
                      <td className="py-2 px-2 text-right text-zinc-400 tabular-nums">
                        {u.watchlistCount}
                      </td>
                      <td className="py-2 pl-2 text-right text-[11px] text-zinc-400 whitespace-nowrap">
                        {new Date(u.createdAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}
