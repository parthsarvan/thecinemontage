"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Search,
  ShieldCheck,
  LogOut,
  User as UserIcon,
  Menu,
  X,
  Shield,
  Sparkles,
  Sun,
  Moon,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Bell,
  CheckCheck,
  Star,
} from "lucide-react";
import { useAuth } from "./AuthProvider";
import { useTheme } from "./ThemeProvider";
import { AppStoreBadge } from "./AppStoreBadge";
import { UserAvatar } from "./UserAvatar";
import type { PublicTitleDTO } from "@/lib/serializers";
import { formatScore } from "@/lib/scoring";

interface NotificationDTO {
  id: string;
  type: string;
  heading: string;
  message: string;
  linkSlug: string | null;
  posterUrl: string | null;
  read: boolean;
  createdAt: string;
}

function formatTimeAgo(iso: string): string {
  const diffMs = Date.now() - Date.parse(iso);
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout, openAuthModal } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [scrolled, setScrolled] = useState(false);
  const [query, setQuery] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  // Live instant search suggestions
  const [searchFocused, setSearchFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<PublicTitleDTO[]>([]);
  const [closestSuggestions, setClosestSuggestions] = useState<PublicTitleDTO[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const desktopSearchRef = useRef<HTMLDivElement>(null);
  const tabletSearchRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLDivElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);

  // Unified User Menu + Notifications state
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [menuTab, setMenuTab] = useState<"menu" | "notifications">("menu");
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationDTO[]>([]);
  const [loadingAlerts, setLoadingAlerts] = useState(false);
  const desktopUserMenuRef = useRef<HTMLDivElement>(null);
  const mobileUserMenuRef = useRef<HTMLDivElement>(null);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    setLoadingAlerts(true);
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setUnreadCount(Number(data.unreadCount ?? 0));
      setNotifications(data.notifications ?? []);
    } catch {
      // ignore
    } finally {
      setLoadingAlerts(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      setNotifications([]);
      setUserMenuOpen(false);
      setMenuTab("menu");
      return;
    }
    loadNotifications();
  }, [user, loadNotifications]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close menus on route change
  useEffect(() => {
    setMobileOpen(false);
    setMobileSearchOpen(false);
    setSearchFocused(false);
    setUserMenuOpen(false);
    setMenuTab("menu");
  }, [pathname]);

  // Debounced live autocomplete suggestions for Navbar search
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setClosestSuggestions([]);
      setLoadingSuggestions(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingSuggestions(true);
      try {
        const res = await fetch(
          `/api/titles?q=${encodeURIComponent(trimmed)}&includeUpcoming=true&limit=6`,
          { signal: controller.signal, cache: "no-store" }
        );
        if (!res.ok) return;
        const data = await res.json();
        setSuggestions(Array.isArray(data.titles) ? data.titles : []);
        setClosestSuggestions(
          Array.isArray(data.closestMatches) ? data.closestMatches.slice(0, 5) : []
        );
      } catch {
        // aborted or network error
      } finally {
        if (!controller.signal.aborted) {
          setLoadingSuggestions(false);
        }
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  // Close live search dropdown on outside click or Escape
  useEffect(() => {
    if (!searchFocused && !mobileSearchOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      const inDesktop = desktopSearchRef.current?.contains(target);
      const inTablet = tabletSearchRef.current?.contains(target);
      const inMobile = mobileSearchRef.current?.contains(target);
      if (!inDesktop && !inTablet && !inMobile) {
        setSearchFocused(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSearchFocused(false);
        setMobileSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [searchFocused, mobileSearchOpen]);

  useEffect(() => {
    if (mobileSearchOpen) {
      setTimeout(() => mobileSearchInputRef.current?.focus(), 40);
    }
  }, [mobileSearchOpen]);

  // Close user menu on outside click or Escape
  useEffect(() => {
    if (!userMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      const inDesktop = desktopUserMenuRef.current?.contains(target);
      const inMobile = mobileUserMenuRef.current?.contains(target);
      if (!inDesktop && !inMobile) {
        setUserMenuOpen(false);
        setMenuTab("menu");
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setUserMenuOpen(false);
        setMenuTab("menu");
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [userMenuOpen]);

  const handleToggleUserMenu = () => {
    const next = !userMenuOpen;
    setUserMenuOpen(next);
    if (next) {
      setMenuTab("menu");
      setMobileOpen(false);
      loadNotifications();
    }
  };

  const handleMarkRead = async (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    setUnreadCount((c) => Math.max(0, c - 1));
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    }).catch(() => {});
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    }).catch(() => {});
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    setMobileOpen(false);
    setMobileSearchOpen(false);
    setSearchFocused(false);
    if (trimmed) {
      router.push(`/explore?q=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/explore");
    }
  };

  const renderSearchSuggestions = (fullWidth = false) => {
    const trimmed = query.trim();
    if (!searchFocused || trimmed.length < 2) return null;
    const list = suggestions.length > 0 ? suggestions : closestSuggestions;
    const isClosest = suggestions.length === 0 && closestSuggestions.length > 0;

    return (
      <div
        className={`absolute ${
          fullWidth ? "left-0 right-0" : "right-0 w-80 sm:w-96"
        } mt-2 overflow-hidden rounded-2xl border border-white/15 bg-[#0e111b]/98 shadow-2xl shadow-black/85 backdrop-blur-xl z-50`}
      >
        {loadingSuggestions && list.length === 0 ? (
          <div className="px-4 py-3.5 text-xs text-zinc-400">
            Searching catalog…
          </div>
        ) : list.length === 0 ? (
          <div className="px-4 py-3.5 text-xs text-zinc-400">
            No matches for &ldquo;{trimmed}&rdquo; — press Enter to explore all titles.
          </div>
        ) : (
          <>
            {isClosest && (
              <div className="border-b border-white/10 bg-white/[0.03] px-3.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-yellow-300">
                Closest Matches
              </div>
            )}
            <div className="max-h-80 overflow-y-auto divide-y divide-white/5">
              {list.map((item) => (
                <Link
                  key={item.id}
                  href={`/title/${item.slug}`}
                  onClick={() => {
                    setSearchFocused(false);
                    setMobileSearchOpen(false);
                    setMobileOpen(false);
                  }}
                  className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-white/[0.06] transition"
                >
                  <img
                    src={item.posterUrl}
                    alt={item.title}
                    className="h-11 w-8 shrink-0 rounded-md object-cover border border-white/10"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold text-white truncate">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-zinc-400 truncate">
                      {item.type === "TV_SERIES" ? "TV Series" : "Movie"} ·{" "}
                      {item.releaseYear} · {item.language}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.isUpcoming ? (
                      <span className="rounded-md border border-amber-400/35 bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                        Soon
                      </span>
                    ) : (
                      <>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[11px] font-black tabular-nums ${item.foundersCutVerdict.scoreBgClass}`}
                        >
                          {formatScore(item.foundersCutScore)}
                        </span>
                        {item.criticScore !== null && (
                          <span className="inline-flex items-center gap-0.5 rounded-md border border-purple-400/35 bg-purple-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-purple-200 tabular-nums">
                            <Star className="h-2.5 w-2.5 fill-current" />
                            {formatScore(item.criticScore)}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </Link>
              ))}
            </div>
            <button
              type="button"
              onClick={handleSearch}
              className="flex w-full items-center justify-between border-t border-white/10 bg-white/[0.03] px-3.5 py-2 text-[11px] font-bold text-yellow-300 hover:bg-white/[0.07] transition cursor-pointer"
            >
              <span className="truncate">
                See all results for &ldquo;{trimmed}&rdquo;
              </span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" />
            </button>
          </>
        )}
      </div>
    );
  };

  const navLinkClass = (active: boolean) =>
    `text-[13px] 2xl:text-sm whitespace-nowrap transition ${
      active
        ? "font-extrabold text-white"
        : "font-medium text-zinc-400 hover:text-white"
    }`;

  const isHeroPage =
    pathname === "/" || pathname === "/movies" || pathname === "/series";

  const overHero = !scrolled && isHeroPage && !mobileOpen && !mobileSearchOpen;

  const renderUserDropdown = () => {
    if (!user || !userMenuOpen) return null;
    return (
      <div className="absolute right-0 mt-2.5 w-72 sm:w-80 overflow-hidden rounded-2xl border border-white/15 bg-[#0e111b]/98 shadow-2xl shadow-black/80 backdrop-blur-xl z-50">
        {menuTab === "menu" ? (
          <>
            {/* User Header */}
            <div className="border-b border-white/10 px-4 py-3.5 bg-white/[0.02]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-extrabold text-white truncate">
                  {user.name}
                </p>
                {user.role === "ADMIN" ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-yellow-400/40 bg-yellow-400/15 px-2 py-0.5 text-[10px] font-extrabold text-yellow-300 shrink-0">
                    <ShieldCheck className="h-2.5 w-2.5" />
                    Admin
                  </span>
                ) : user.isCritic ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-purple-400/40 bg-purple-500/20 px-2 py-0.5 text-[10px] font-extrabold text-purple-200 shrink-0">
                    <Star className="h-2.5 w-2.5 fill-purple-300 text-purple-300" />
                    Critic
                  </span>
                ) : null}
              </div>
              <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                {user.email}
              </p>
            </div>

            {/* Menu Items */}
            <div className="p-2 space-y-0.5">
              <Link
                href="/account"
                onClick={() => setUserMenuOpen(false)}
                className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-xs font-bold text-zinc-200 hover:bg-white/[0.06] hover:text-white transition"
              >
                <span className="flex items-center gap-2.5">
                  <UserIcon className="h-4 w-4 text-yellow-400 shrink-0" />
                  My Account
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-zinc-500" />
              </Link>

              <button
                type="button"
                onClick={() => {
                  setMenuTab("notifications");
                  loadNotifications();
                }}
                className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-xs font-bold text-zinc-200 hover:bg-white/[0.06] hover:text-white transition cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Bell className="h-4 w-4 text-sky-400 shrink-0" />
                  Notifications
                </span>
                <span className="flex items-center gap-1.5">
                  {unreadCount > 0 && (
                    <span className="flex h-4 min-w-[18px] items-center justify-center rounded-full bg-yellow-400 px-1.5 text-[10px] font-black text-black">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                  <ChevronRight className="h-3.5 w-3.5 text-zinc-500" />
                </span>
              </button>

              <Link
                href="/wrapped"
                onClick={() => setUserMenuOpen(false)}
                className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-xs font-bold text-zinc-200 hover:bg-white/[0.06] hover:text-white transition"
              >
                <span className="flex items-center gap-2.5">
                  <Sparkles className="h-4 w-4 text-indigo-400 shrink-0" />
                  CineMontage Wrapped
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-zinc-500" />
              </Link>

              {user.role === "ADMIN" && (
                <Link
                  href="/admin"
                  onClick={() => setUserMenuOpen(false)}
                  className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-xs font-bold text-yellow-300 hover:bg-yellow-400/10 transition"
                >
                  <span className="flex items-center gap-2.5">
                    <ShieldCheck className="h-4 w-4 text-yellow-400 shrink-0" />
                    Admin Studio
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 text-yellow-400/60" />
                </Link>
              )}
            </div>

            <div className="border-t border-white/10 p-2">
              <button
                type="button"
                onClick={async () => {
                  setUserMenuOpen(false);
                  await logout();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 transition cursor-pointer"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                Sign Out
              </button>
            </div>
          </>
        ) : (
          /* Inline Notifications Panel */
          <>
            <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-3">
              <button
                type="button"
                onClick={() => setMenuTab("menu")}
                className="inline-flex items-center gap-1 text-xs font-extrabold text-zinc-200 hover:text-white transition cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
                Review Alerts
              </button>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-400 hover:text-white transition cursor-pointer"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark all read
                </button>
              )}
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-white/5">
              {loadingAlerts && notifications.length === 0 ? (
                <div className="py-10 text-center text-xs text-zinc-400">
                  Checking alerts...
                </div>
              ) : notifications.length === 0 ? (
                <div className="px-5 py-10 text-center space-y-1.5">
                  <Bell className="mx-auto h-6 w-6 text-zinc-600" />
                  <p className="text-xs font-bold text-zinc-300">
                    No alerts yet
                  </p>
                  <p className="text-[11px] text-zinc-500 leading-relaxed">
                    Tap <strong className="text-yellow-300">Notify Me</strong>{" "}
                    on any Coming Soon title and we&apos;ll alert you the moment
                    the verdict drops.
                  </p>
                </div>
              ) : (
                notifications.map((n) => {
                  const href = n.linkSlug ? `/title/${n.linkSlug}` : "/";
                  return (
                    <Link
                      key={n.id}
                      href={href}
                      onClick={() => {
                        if (!n.read) handleMarkRead(n.id);
                        setUserMenuOpen(false);
                        setMenuTab("menu");
                      }}
                      className={`flex items-start gap-3 px-4 py-3 hover:bg-white/[0.04] transition ${
                        n.read ? "opacity-75" : "bg-yellow-400/[0.05]"
                      }`}
                    >
                      {n.posterUrl ? (
                        <img
                          src={n.posterUrl}
                          alt=""
                          className="h-12 w-8 rounded-md object-cover border border-white/10 shrink-0 mt-0.5"
                        />
                      ) : (
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-yellow-400/15 text-yellow-300 shrink-0">
                          <Bell className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-white truncate">
                            {n.heading}
                          </p>
                          {!n.read && (
                            <span className="h-2 w-2 rounded-full bg-yellow-400 shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-300 leading-snug line-clamp-2">
                          {n.message}
                        </p>
                        <p className="text-[10px] text-zinc-500">
                          {formatTimeAgo(n.createdAt)}
                        </p>
                      </div>
                    </Link>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <header
      data-navbar-over-hero={overHero ? "true" : "false"}
      className={`fixed top-0 left-0 right-0 z-40 transition-all duration-300 ${
        !overHero
          ? "bg-[#08090d]/95 backdrop-blur-xl border-b border-white/10 shadow-lg shadow-black/40"
          : "bg-gradient-to-b from-black/90 via-black/45 to-transparent"
      }`}
      style={{
        paddingLeft: "env(safe-area-inset-left)",
        paddingRight: "env(safe-area-inset-right)",
      }}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 sm:gap-3 px-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-5 2xl:gap-7 min-w-0 shrink-0">
          <Link href="/" className="flex items-center gap-2 group shrink-0">
            <img
              src="/logo.png"
              alt="theCineMontage"
              className="h-8 w-8 rounded-lg object-cover border border-yellow-400/35 shadow-md shadow-black/50 group-hover:scale-105 transition"
            />
            <span className="text-[15px] sm:text-base font-extrabold tracking-tight text-white whitespace-nowrap">
              the<span className="text-yellow-400">Cine</span>Montage
            </span>
          </Link>

          {/* Spacious single-line nav at xl (1280px+) */}
          <nav className="hidden xl:flex items-center gap-5 2xl:gap-6 shrink-0">
            <Link href="/" className={navLinkClass(pathname === "/")}>
              Home
            </Link>
            <Link
              href="/movies"
              className={navLinkClass(pathname === "/movies")}
            >
              Movies
            </Link>
            <Link
              href="/series"
              className={navLinkClass(pathname === "/series")}
            >
              TV Series
            </Link>
            <Link
              href="/book-tickets"
              className={navLinkClass(pathname === "/book-tickets")}
            >
              Book Tickets
            </Link>
            <Link
              href="/critics"
              className={navLinkClass(pathname === "/critics")}
            >
              Critics
            </Link>
            <Link
              href="/why-cinemontage"
              className={navLinkClass(pathname === "/why-cinemontage")}
            >
              Why CineMontage
            </Link>
          </nav>
        </div>

        {/* Desktop Right Controls (Ultra-Clean: Search · Theme · Single User Menu Pill) */}
        <div className="hidden xl:flex items-center gap-2.5 shrink-0">
          <div ref={desktopSearchRef} className="relative">
            <form onSubmit={handleSearch} className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={query}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSearchFocused(true);
                }}
                placeholder="Search titles, cast..."
                className="w-44 2xl:w-56 rounded-full border border-white/10 bg-white/5 pl-8 pr-3 py-1.5 text-xs 2xl:text-sm text-white placeholder-zinc-400 focus:w-56 2xl:focus:w-72 focus:border-yellow-400/60 focus:bg-black/60 focus:outline-none transition-all"
              />
            </form>
            {renderSearchSuggestions(false)}
          </div>

          {/* Dark / Light Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-300 transition cursor-pointer shrink-0"
            title={
              theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"
            }
            aria-label={
              theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"
            }
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4 text-yellow-300" />
            ) : (
              <Moon className="h-4 w-4 text-indigo-300" />
            )}
          </button>

          {!loading && user ? (
            <div ref={desktopUserMenuRef} className="relative">
              <button
                type="button"
                onClick={handleToggleUserMenu}
                className={`relative flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs sm:text-[13px] font-semibold transition cursor-pointer ${
                  userMenuOpen
                    ? "border-yellow-400/60 bg-white/12 text-white"
                    : "border-white/15 bg-white/5 text-zinc-200 hover:border-yellow-400/45 hover:bg-white/10 hover:text-white"
                }`}
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
              >
                {user.avatarUrl ? (
                  <UserAvatar
                    name={user.name}
                    avatarUrl={user.avatarUrl}
                    sizeClass="h-5 w-5"
                    textClass="text-[9px]"
                    ringClass="ring-1 ring-yellow-400/50"
                  />
                ) : (
                  <UserIcon className="h-3.5 w-3.5 text-yellow-400 shrink-0" />
                )}
                <span className="max-w-[125px] truncate">{user.name}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-zinc-400 transition-transform ${
                    userMenuOpen ? "rotate-180 text-yellow-300" : ""
                  }`}
                />
                {unreadCount > 0 && (
                  <span
                    className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-yellow-400 px-1 text-[9px] font-black text-black shadow"
                    title={`${unreadCount} unread alerts`}
                  >
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {renderUserDropdown()}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={() => openAuthModal("login")}
                className="rounded-full px-3.5 py-1.5 text-sm font-medium text-zinc-200 hover:bg-white/10 transition cursor-pointer whitespace-nowrap"
              >
                Sign In
              </button>
              <button
                onClick={() => openAuthModal("register")}
                className="rounded-full bg-yellow-400 px-4 py-1.5 text-sm font-bold text-black hover:bg-yellow-300 transition cursor-pointer whitespace-nowrap"
              >
                Join The Room
              </button>
            </div>
          )}
        </div>

        {/* Phone (Portrait & Landscape) & Tablet Right Controls (< xl) */}
        <div className="flex xl:hidden items-center gap-1.5 sm:gap-2 shrink-0">
          <div ref={tabletSearchRef} className="hidden md:block relative">
            <form onSubmit={handleSearch} className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={query}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSearchFocused(true);
                }}
                placeholder="Search titles..."
                className="w-44 lg:w-56 rounded-full border border-white/10 bg-white/5 pl-8 pr-3 py-1.5 text-sm text-white placeholder-zinc-400 focus:border-yellow-400/60 focus:bg-black/60 focus:outline-none transition-all"
              />
            </form>
            {renderSearchSuggestions(false)}
          </div>

          {/* Dedicated Mobile Header Search Button (< md) */}
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              setUserMenuOpen(false);
              setMobileSearchOpen((prev) => !prev);
              setSearchFocused(true);
            }}
            className={`flex md:hidden h-9 w-9 items-center justify-center rounded-full border transition cursor-pointer shrink-0 ${
              mobileSearchOpen
                ? "border-yellow-400/70 bg-yellow-400/20 text-yellow-300"
                : "border-white/15 bg-white/10 text-white hover:border-yellow-400/50 hover:text-yellow-300"
            }`}
            title="Search titles & cast"
            aria-label="Search titles & cast"
          >
            {mobileSearchOpen ? (
              <X className="h-4 w-4" />
            ) : (
              <Search className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-zinc-200 hover:border-yellow-400/50 transition cursor-pointer shrink-0"
            title={
              theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"
            }
            aria-label={
              theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"
            }
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4 text-yellow-300" />
            ) : (
              <Moon className="h-4 w-4 text-indigo-300" />
            )}
          </button>

          {!loading && !user && (
            <>
              <button
                type="button"
                onClick={() => openAuthModal("login")}
                className="hidden sm:inline-flex rounded-full px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10 transition cursor-pointer whitespace-nowrap"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => openAuthModal("register")}
                className="rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:border-yellow-400/60 hover:text-yellow-300 transition cursor-pointer whitespace-nowrap"
              >
                Join
              </button>
            </>
          )}

          {!loading && user && (
            <div ref={mobileUserMenuRef} className="relative">
              <button
                type="button"
                onClick={handleToggleUserMenu}
                className={`relative flex h-9 sm:w-auto sm:px-3 w-9 items-center justify-center gap-1.5 rounded-full border text-xs transition cursor-pointer ${
                  userMenuOpen
                    ? "border-yellow-400/60 bg-white/12 text-white"
                    : "border-white/15 bg-white/5 text-zinc-200 hover:border-yellow-400/40"
                }`}
                aria-label="Account menu"
              >
                {user.avatarUrl ? (
                  <UserAvatar
                    name={user.name}
                    avatarUrl={user.avatarUrl}
                    sizeClass="h-6 w-6 sm:h-5 sm:w-5"
                    textClass="text-[9px]"
                    ringClass="ring-1 ring-yellow-400/50"
                  />
                ) : (
                  <UserIcon className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-yellow-300 shrink-0" />
                )}
                <span className="hidden sm:inline max-w-[95px] truncate font-medium">
                  {user.name}
                </span>
                <ChevronDown className="hidden sm:inline h-3 w-3 text-zinc-400" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-yellow-400 px-1 text-[9px] font-black text-black shadow">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {renderUserDropdown()}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setUserMenuOpen(false);
              setMobileSearchOpen(false);
              setMobileOpen((prev) => !prev);
            }}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white hover:bg-white/15 transition cursor-pointer shrink-0"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
          >
            {mobileOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>

      {/* Expandable Mobile Header Search Bar (< md) */}
      {mobileSearchOpen && (
        <div
          ref={mobileSearchRef}
          className="md:hidden border-t border-white/10 bg-[#08090d]/98 px-4 py-3 backdrop-blur-xl"
        >
          <div className="relative">
            <form onSubmit={handleSearch} className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-yellow-400" />
              <input
                ref={mobileSearchInputRef}
                type="text"
                value={query}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSearchFocused(true);
                }}
                placeholder="Search movies, TV shows, cast..."
                className="w-full rounded-xl border border-yellow-400/45 bg-white/5 pl-10 pr-10 py-2.5 text-sm text-white placeholder-zinc-400 focus:border-yellow-400 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </form>
            {renderSearchSuggestions(true)}
          </div>
        </div>
      )}

      {/* Mobile & Tablet Slide-Down Drawer (< xl) */}
      {mobileOpen && (
        <div className="xl:hidden border-t border-white/10 bg-[#08090d]/98 px-4 pt-4 pb-6 space-y-5 max-h-[calc(100dvh-4rem)] overflow-y-auto">
          <form onSubmit={handleSearch} className="relative md:hidden">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search movies, TV shows, cast..."
              className="w-full rounded-xl border border-white/15 bg-white/5 pl-10 pr-4 py-2.5 text-sm text-white placeholder-zinc-400 focus:border-yellow-400 focus:outline-none"
            />
          </form>

          <nav className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {[
              { href: "/", label: "Home" },
              { href: "/movies", label: "Movies" },
              { href: "/series", label: "TV Series" },
              { href: "/book-tickets", label: "Book Tickets" },
              { href: "/critics", label: "Approved Critics" },
              { href: "/why-cinemontage", label: "Why CineMontage" },
              { href: "/explore", label: "Explore All" },
              { href: "/wrapped", label: "Diary & Wrapped" },
              { href: "/founder", label: "The Founders" },
              { href: "/privacy", label: "Privacy Policy" },
            ].map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition ${
                    active
                      ? "border-yellow-400/50 bg-yellow-400/15 text-yellow-300"
                      : "border-white/10 bg-white/[0.03] text-zinc-200 hover:border-yellow-400/40 hover:text-white"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-white/10 pt-4 space-y-2.5">
            {!user && (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    openAuthModal("login");
                  }}
                  className="rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm font-semibold text-white cursor-pointer"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    openAuthModal("register");
                  }}
                  className="rounded-xl bg-yellow-400 py-2.5 text-sm font-bold text-black cursor-pointer"
                >
                  Create Account
                </button>
              </div>
            )}

            <div className="pt-1">
              <AppStoreBadge variant="fullWidth" />
            </div>

            <Link
              href="/privacy"
              onClick={() => setMobileOpen(false)}
              className="flex items-center justify-center gap-1.5 pt-1 text-xs text-zinc-500 hover:text-zinc-300"
            >
              <Shield className="h-3.5 w-3.5" />
              100% Ad-Free • Privacy Policy
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
