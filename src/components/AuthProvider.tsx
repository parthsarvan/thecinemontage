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
  role: "MEMBER" | "ADMIN";
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  libraryLoaded: boolean;
  watchlistIds: Set<string>;
  watchlistTitles: PublicTitleDTO[];
  notifyingIds: Set<string>;
  toggleWatchlist: (titleId: string) => Promise<boolean | null>;
  toggleNotify: (
    titleId: string
  ) => Promise<{ interested: boolean; notifyCount: number } | null>;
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
  toggleWatchlist: async () => null,
  toggleNotify: async () => null,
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
  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState<"login" | "register">("login");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadUserLibrary = useCallback(async () => {
    try {
      const [wlRes, notifyRes] = await Promise.all([
        fetch("/api/watchlist", { cache: "no-store" }),
        fetch("/api/upcoming/notify", { cache: "no-store" }),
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
  }, [refreshUser]);

  useEffect(() => {
    if (user) {
      loadUserLibrary();
    } else {
      setLibraryLoaded(false);
      setWatchlistIds(new Set());
      setWatchlistTitles([]);
      setNotifyingIds(new Set());
    }
  }, [user, loadUserLibrary]);

  const openAuthModal = useCallback((initialMode: "login" | "register" = "login") => {
    setMode(initialMode);
    setError(null);
    setModalOpen(true);
  }, []);

  const toggleWatchlist = useCallback(
    async (titleId: string): Promise<boolean | null> => {
      if (!user) {
        openAuthModal("register");
        return null;
      }

      // Optimistic toggle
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
          // Revert on error
          await loadUserLibrary();
          return null;
        }
        const data = await res.json();
        // Refresh full watchlist titles cleanly so HomeWatchlistRow updates immediately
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

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
  }, []);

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
        toggleWatchlist,
        toggleNotify,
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
                  {mode === "login"
                    ? "Sign in to theCineMontage"
                    : "Join The Room"}
                </h2>
                <p className="text-xs text-zinc-400">
                  {mode === "login"
                    ? "Rate movies & TV shows or access Founder Studio."
                    : "Create a free account to post your score in The Room."}
                </p>
              </div>
            </div>

            <div className="mt-5 flex rounded-lg bg-white/5 p-1 text-sm">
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

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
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
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Password
                </label>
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
          </div>
        </div>
      )}
    </AuthContext.Provider>
  );
}
