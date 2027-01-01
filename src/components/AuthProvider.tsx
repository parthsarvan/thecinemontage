"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import Link from "next/link";
import { X, Loader2 } from "lucide-react";
import type { PublicTitleDTO } from "@/lib/serializers";

export interface AuthUser {
  userId: string;
  email: string;
  name: string;
  avatarUrl?: string | null;
  role: "MEMBER" | "ADMIN";
  emailVerified?: boolean;
  isCritic?: boolean;
  criticPublication?: string | null;
}

export type WatchVenue = "IMAX" | "THEATER" | "COUCH";

export interface DiaryBadgeInfo {
  venue: WatchVenue;
  watchedOn: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  libraryLoaded: boolean;
  watchlistIds: Set<string>;
  watchlistTitles: PublicTitleDTO[];
  notifyingIds: Set<string>;
  followingIds: Set<string>;
  blockedIds: Set<string>;
  diaryByTitleId: Record<string, DiaryBadgeInfo>;
  toggleWatchlist: (titleId: string) => Promise<boolean | null>;
  toggleNotify: (
    titleId: string
  ) => Promise<{ interested: boolean; notifyCount: number } | null>;
  toggleFollow: (
    memberId: string
  ) => Promise<{ following: boolean; followerCount: number } | null>;
  blockUser: (memberId: string) => Promise<boolean>;
  unblockUser: (memberId: string) => Promise<boolean>;
  logDiaryEntry: (titleId: string, venue: WatchVenue) => Promise<boolean>;
  removeDiaryEntry: (titleId: string) => Promise<boolean>;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  openAuthModal: (mode?: "login" | "register") => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  libraryLoaded: false,
  watchlistIds: new Set(),
  watchlistTitles: [],
  notifyingIds: new Set(),
  followingIds: new Set(),
  blockedIds: new Set(),
  diaryByTitleId: {},
  toggleWatchlist: async () => null,
  toggleNotify: async () => null,
  toggleFollow: async () => null,
  blockUser: async () => false,
  unblockUser: async () => false,
  logDiaryEntry: async () => false,
  removeDiaryEntry: async () => false,
  refreshUser: async () => {},
  logout: async () => {},
  openAuthModal: () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [libraryLoaded, setLibraryLoaded] = useState(false);
  const [watchlistIds, setWatchlistIds] = useState<Set<string>>(new Set());
  const [watchlistTitles, setWatchlistTitles] = useState<PublicTitleDTO[]>([]);
  const [notifyingIds, setNotifyingIds] = useState<Set<string>>(new Set());
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [blockedIds, setBlockedIds] = useState<Set<string>>(new Set());
  const [diaryByTitleId, setDiaryByTitleId] = useState<
    Record<string, DiaryBadgeInfo>
  >({});

  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState<"login" | "register" | "forgot">("login");
  const [oauthStatus, setOauthStatus] = useState<{
    google: boolean;
    apple: boolean;
  }>({ google: false, apple: false });

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [resetStep, setResetStep] = useState<"request" | "confirm">("request");
  const [resetCode, setResetCode] = useState("");
  const [resetNewPassword, setResetNewPassword] = useState("");
  const [resetInfo, setResetInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadUserLibrary = useCallback(async () => {
    try {
      const [wlRes, notifyRes, followRes, blockRes, diaryRes] = await Promise.all([
        fetch("/api/watchlist", { cache: "no-store" }),
        fetch("/api/upcoming/notify", { cache: "no-store" }),
        fetch("/api/members/following", { cache: "no-store" }),
        fetch("/api/members/blocked", { cache: "no-store" }),
        fetch("/api/diary", { cache: "no-store" }),
      ]);
      if (wlRes.ok) {
        const wlData = await wlRes.json();
        setWatchlistIds(new Set<string>(wlData.titleIds ?? []));
        setWatchlistTitles(wlData.titles ?? []);
      }
      if (notifyRes.ok) {
        const nData = await notifyRes.json();
        setNotifyingIds(new Set<string>(nData.titleIds ?? []));
      }
      if (followRes.ok) {
        const fData = await followRes.json();
        setFollowingIds(new Set<string>(fData.followingIds ?? []));
      }
      if (blockRes.ok) {
        const bData = await blockRes.json();
        setBlockedIds(new Set<string>(bData.blockedIds ?? []));
      }
      if (diaryRes.ok) {
        const dData = await diaryRes.json();
        setDiaryByTitleId(dData.byTitleId ?? {});
      }
    } catch {
      // ignore
    } finally {
      setLibraryLoaded(true);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      const data = await res.json();
      setUser(data.user ?? null);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
    fetch("/api/auth/oauth/status", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setOauthStatus({ google: Boolean(d.google), apple: Boolean(d.apple) });
      })
      .catch(() => {});

    // Surface OAuth callback errors if redirected back with ?oauth_error=
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const oauthErr = sp.get("oauth_error");
      if (oauthErr) {
        setModalOpen(true);
        if (oauthErr === "google_not_configured") {
          setError(
            "Sign in with Google is wired and ready — add GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET to .env to activate."
          );
        } else if (oauthErr === "apple_not_configured") {
          setError(
            "Sign in with Apple is wired and ready — add APPLE_CLIENT_ID to .env to activate."
          );
        } else {
          setError("Could not complete social sign-in. Please try again.");
        }
        sp.delete("oauth_error");
        const cleanUrl = `${window.location.pathname}${
          sp.toString() ? `?${sp.toString()}` : ""
        }${window.location.hash}`;
        window.history.replaceState({}, "", cleanUrl);
      }
    }
  }, [refreshUser]);

  useEffect(() => {
    if (user) {
      loadUserLibrary();
    } else {
      setLibraryLoaded(false);
      setWatchlistIds(new Set());
      setWatchlistTitles([]);
      setNotifyingIds(new Set());
      setFollowingIds(new Set());
      setBlockedIds(new Set());
      setDiaryByTitleId({});
    }
  }, [user, loadUserLibrary]);

  const openAuthModal = useCallback(
    (initialMode: "login" | "register" = "login") => {
      setMode(initialMode);
      setResetStep("request");
      setResetCode("");
      setResetNewPassword("");
      setResetInfo(null);
      setError(null);
      setModalOpen(true);
    },
    []
  );

  const toggleWatchlist = useCallback(
    async (titleId: string): Promise<boolean | null> => {
      if (!user) {
        openAuthModal("register");
        return null;
      }

      const wasIn = watchlistIds.has(titleId);
      setWatchlistIds((prev) => {
        const next = new Set(prev);
        if (wasIn) next.delete(titleId);
        else next.add(titleId);
        return next;
      });
      if (wasIn) {
        setWatchlistTitles((prev) => prev.filter((t) => t.id !== titleId));
      }

      try {
        const res = await fetch("/api/watchlist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ titleId }),
        });
        if (!res.ok) {
          await loadUserLibrary();
          return null;
        }
        const data = await res.json();
        const wlRes = await fetch("/api/watchlist", { cache: "no-store" });
        if (wlRes.ok) {
          const wlData = await wlRes.json();
          setWatchlistIds(new Set<string>(wlData.titleIds ?? []));
          setWatchlistTitles(wlData.titles ?? []);
        }
        return Boolean(data.inWatchlist);
      } catch {
        await loadUserLibrary();
        return null;
      }
    },
    [user, watchlistIds, openAuthModal, loadUserLibrary]
  );

  const toggleNotify = useCallback(
    async (
      titleId: string
    ): Promise<{ interested: boolean; notifyCount: number } | null> => {
      if (!user) {
        openAuthModal("register");
        return null;
      }

      const wasNotifying = notifyingIds.has(titleId);
      setNotifyingIds((prev) => {
        const next = new Set(prev);
        if (wasNotifying) next.delete(titleId);
        else next.add(titleId);
        return next;
      });

      try {
        const res = await fetch("/api/upcoming/notify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ titleId }),
        });
        if (!res.ok) {
          await loadUserLibrary();
          return null;
        }
        const data = await res.json();
        const interested = Boolean(data.interested);
        setNotifyingIds((prev) => {
          const next = new Set(prev);
          if (interested) next.add(titleId);
          else next.delete(titleId);
          return next;
        });
        return {
          interested,
          notifyCount: Number(data.notifyCount ?? 0),
        };
      } catch {
        await loadUserLibrary();
        return null;
      }
    },
    [user, notifyingIds, openAuthModal, loadUserLibrary]
  );

  const toggleFollow = useCallback(
    async (
      memberId: string
    ): Promise<{ following: boolean; followerCount: number } | null> => {
      if (!user) {
        openAuthModal("register");
        return null;
      }
      const wasFollowing = followingIds.has(memberId);
      setFollowingIds((prev) => {
        const next = new Set(prev);
        if (wasFollowing) next.delete(memberId);
        else next.add(memberId);
        return next;
      });

      try {
        const res = await fetch(`/api/members/${memberId}/follow`, {
          method: "POST",
        });
        if (!res.ok) {
          await loadUserLibrary();
          return null;
        }
        const data = await res.json();
        const following = Boolean(data.following);
        setFollowingIds((prev) => {
          const next = new Set(prev);
          if (following) next.add(memberId);
          else next.delete(memberId);
          return next;
        });
        return { following, followerCount: Number(data.followerCount ?? 0) };
      } catch {
        await loadUserLibrary();
        return null;
      }
    },
    [user, followingIds, openAuthModal, loadUserLibrary]
  );

  const blockUser = useCallback(
    async (memberId: string): Promise<boolean> => {
      if (!user) {
        openAuthModal("login");
        return false;
      }
      setBlockedIds((prev) => new Set(prev).add(memberId));
      setFollowingIds((prev) => {
        const next = new Set(prev);
        next.delete(memberId);
        return next;
      });
      try {
        const res = await fetch(`/api/members/${memberId}/block`, {
          method: "POST",
        });
        if (!res.ok) {
          await loadUserLibrary();
          return false;
        }
        return true;
      } catch {
        await loadUserLibrary();
        return false;
      }
    },
    [user, openAuthModal, loadUserLibrary]
  );

  const unblockUser = useCallback(
    async (memberId: string): Promise<boolean> => {
      if (!user) return false;
      setBlockedIds((prev) => {
        const next = new Set(prev);
        next.delete(memberId);
        return next;
      });
      try {
        const res = await fetch(`/api/members/${memberId}/block`, {
          method: "DELETE",
        });
        if (!res.ok) {
          await loadUserLibrary();
          return false;
        }
        return true;
      } catch {
        await loadUserLibrary();
        return false;
      }
    },
    [user, loadUserLibrary]
  );

  const logDiaryEntry = useCallback(
    async (titleId: string, venue: WatchVenue): Promise<boolean> => {
      if (!user) {
        openAuthModal("register");
        return false;
      }
      const nowIso = new Date().toISOString();
      setDiaryByTitleId((prev) => ({
        ...prev,
        [titleId]: { venue, watchedOn: nowIso },
      }));
      try {
        const res = await fetch("/api/diary", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ titleId, venue }),
        });
        if (!res.ok) {
          await loadUserLibrary();
          return false;
        }
        return true;
      } catch {
        await loadUserLibrary();
        return false;
      }
    },
    [user, openAuthModal, loadUserLibrary]
  );

  const removeDiaryEntry = useCallback(
    async (titleId: string): Promise<boolean> => {
      if (!user) return false;
      setDiaryByTitleId((prev) => {
        const next = { ...prev };
        delete next[titleId];
        return next;
      });
      try {
        const res = await fetch(
          `/api/diary?titleId=${encodeURIComponent(titleId)}`,
          { method: "DELETE" }
        );
        if (!res.ok) {
          await loadUserLibrary();
          return false;
        }
        return true;
      } catch {
        await loadUserLibrary();
        return false;
      }
    },
    [user, loadUserLibrary]
  );

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
  }, []);

  const handleOAuthClick = (provider: "google" | "apple") => {
    const nextPath =
      typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search}`
        : "/";
    if (provider === "google" && !oauthStatus.google) {
      setError(
        "Sign in with Google is ready to activate — add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env."
      );
      return;
    }
    if (provider === "apple" && !oauthStatus.apple) {
      setError(
        "Sign in with Apple is ready to activate — add APPLE_CLIENT_ID in .env (Apple Developer Services ID)."
      );
      return;
    }
    window.location.href = `/api/auth/${provider}?next=${encodeURIComponent(
      nextPath
    )}`;
  };

  const handleForgotRequest = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    setResetInfo(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not send reset code.");
        return;
      }
      setResetStep("confirm");
      setResetInfo(
        data.devPreviewCode
          ? `${data.message} (Dev code: ${data.devPreviewCode})`
          : data.message || "We sent a 6-digit reset code to your email."
      );
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          code: resetCode,
          newPassword: resetNewPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not reset password.");
        return;
      }
      setUser(data.user);
      setModalOpen(false);
      setName("");
      setEmail("");
      setPassword("");
      setResetCode("");
      setResetNewPassword("");
      setResetStep("request");
      setResetInfo(null);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login" ? { email, password } : { name, email, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Something went wrong.");
        return;
      }
      setUser(data.user);
      setModalOpen(false);
      setName("");
      setEmail("");
      setPassword("");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        libraryLoaded,
        watchlistIds,
        watchlistTitles,
        notifyingIds,
        followingIds,
        blockedIds,
        diaryByTitleId,
        toggleWatchlist,
        toggleNotify,
        toggleFollow,
        blockUser,
        unblockUser,
        logDiaryEntry,
        removeDiaryEntry,
        refreshUser,
        logout,
        openAuthModal,
      }}
    >
      {children}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-white/10 bg-[#11131b] p-6 sm:p-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setModalOpen(false)}
              className="absolute right-4 top-4 rounded-full p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white transition"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-3 mb-2">
              <img
                src="/logo.png"
                alt="theCineMontage"
                className="h-10 w-10 rounded-xl object-cover border border-yellow-400/35 shadow-md shrink-0"
              />
              <div>
                <h2 className="text-xl font-bold tracking-tight text-white">
                  {mode === "forgot"
                    ? "Reset Your Password"
                    : mode === "login"
                      ? "Sign in to theCineMontage"
                      : "Join The Room"}
                </h2>
                <p className="text-xs text-zinc-400">
                  {mode === "forgot"
                    ? "Enter your email and we’ll send a 6-digit reset code."
                    : mode === "login"
                      ? "Rate movies, follow critics & track your Watch Diary."
                      : "Create a free account in 1 tap — zero ads forever."}
                </p>
              </div>
            </div>

            {mode === "forgot" ? (
              <div className="mt-5 space-y-4">
                {resetStep === "request" ? (
                  <form onSubmit={handleForgotRequest} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                        Account Email Address
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full rounded-lg border border-white/10 bg-[#090b10] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
                      />
                    </div>

                    {error && (
                      <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                        {error}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-yellow-400 py-2.5 text-sm font-bold text-black hover:bg-yellow-300 disabled:opacity-60 transition cursor-pointer"
                    >
                      {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                      Send 6-Digit Reset Code
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleResetConfirm} className="space-y-4">
                    {resetInfo && (
                      <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200 leading-relaxed">
                        {resetInfo}
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                        6-Digit Reset Code
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        maxLength={6}
                        value={resetCode}
                        onChange={(e) =>
                          setResetCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                        }
                        placeholder="123456"
                        className="w-full rounded-lg border border-white/10 bg-[#090b10] px-3.5 py-2.5 text-center text-lg font-black tracking-[0.3em] text-yellow-300 placeholder-zinc-600 focus:border-yellow-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                        New Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={resetNewPassword}
                        onChange={(e) => setResetNewPassword(e.target.value)}
                        placeholder="Minimum 6 characters"
                        className="w-full rounded-lg border border-white/10 bg-[#090b10] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
                      />
                    </div>

                    {error && (
                      <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                        {error}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting || resetCode.length !== 6}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-yellow-400 py-2.5 text-sm font-bold text-black hover:bg-yellow-300 disabled:opacity-60 transition cursor-pointer"
                    >
                      {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                      Reset Password &amp; Sign In
                    </button>

                    <div className="flex items-center justify-between text-xs">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleForgotRequest()}
                        className="text-yellow-400 hover:underline font-medium cursor-pointer disabled:opacity-50"
                      >
                        Resend code
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setResetStep("request");
                          setResetCode("");
                          setError(null);
                          setResetInfo(null);
                        }}
                        className="text-zinc-400 hover:text-white transition cursor-pointer"
                      >
                        Use a different email
                      </button>
                    </div>
                  </form>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setResetStep("request");
                    setResetCode("");
                    setResetNewPassword("");
                    setResetInfo(null);
                    setError(null);
                  }}
                  className="w-full text-center text-xs font-semibold text-zinc-400 hover:text-white transition cursor-pointer pt-1"
                >
                  ← Back to Sign In
                </button>
              </div>
            ) : (
            <>
            {/* 1-Tap Social Sign-In (Google & Apple) */}
            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => handleOAuthClick("google")}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-white py-2.5 px-4 text-sm font-bold text-zinc-900 hover:bg-zinc-100 transition cursor-pointer shadow-sm"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                Continue with Google
              </button>

              <button
                type="button"
                onClick={() => handleOAuthClick("apple")}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-white/20 bg-black py-2.5 px-4 text-sm font-bold text-white hover:bg-zinc-900 transition cursor-pointer"
              >
                <svg
                  className="h-4 w-4 fill-current"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
                </svg>
                Continue with Apple
              </button>
            </div>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-white/10" />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                or with email
              </span>
              <div className="h-px flex-1 bg-white/10" />
            </div>

            <div className="flex rounded-lg bg-white/5 p-1 text-sm">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                className={`flex-1 rounded-md py-1.5 font-medium transition ${
                  mode === "login"
                    ? "bg-yellow-400 text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError(null);
                }}
                className={`flex-1 rounded-md py-1.5 font-medium transition ${
                  mode === "register"
                    ? "bg-yellow-400 text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {mode === "register" && (
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Display Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Aarav Shah"
                    className="w-full rounded-lg border border-white/10 bg-[#090b10] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-white/10 bg-[#090b10] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-zinc-300">
                    Password
                  </label>
                  {mode === "login" && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode("forgot");
                        setResetStep("request");
                        setResetCode("");
                        setResetNewPassword("");
                        setResetInfo(null);
                        setError(null);
                      }}
                      className="text-xs font-semibold text-yellow-400 hover:text-yellow-300 hover:underline transition cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-lg border border-white/10 bg-[#090b10] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
                />
              </div>

              {error && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-yellow-400 py-2.5 text-sm font-bold text-black hover:bg-yellow-300 disabled:opacity-60 transition cursor-pointer"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {mode === "login" ? "Sign In" : "Create Free Account"}
              </button>

              {mode === "register" && (
                <p className="text-[11px] text-center text-zinc-400 leading-relaxed">
                  By creating an account, you agree to our{" "}
                  <Link
                    href="/privacy"
                    onClick={() => setModalOpen(false)}
                    className="text-yellow-400 hover:underline font-medium"
                  >
                    Privacy Policy
                  </Link>
                  . Zero ads, and you can permanently delete your account anytime
                  from Account Settings.
                </p>
              )}
            </form>
            </>
            )}
          </div>
        </div>
      )}
    </AuthContext.Provider>
  );
}
