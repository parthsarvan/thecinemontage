"use client";

import React, { useEffect, useState } from "react";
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
} from "lucide-react";
import { useAuth } from "./AuthProvider";
import { useTheme } from "./ThemeProvider";
import { AppStoreBadge } from "./AppStoreBadge";
import { NotificationBell } from "./NotificationBell";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout, openAuthModal } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [scrolled, setScrolled] = useState(false);
  const [query, setQuery] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    setMobileOpen(false);
    if (trimmed) {
      router.push(`/explore?q=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/explore");
    }
  };

  const navLinkClass = (active: boolean) =>
    `text-[13px] 2xl:text-sm whitespace-nowrap transition ${
      active
        ? "font-extrabold text-white"
        : "font-medium text-zinc-400 hover:text-white"
    }`;

  const isHeroPage =
    pathname === "/" || pathname === "/movies" || pathname === "/series";

  const overHero = !scrolled && isHeroPage && !mobileOpen;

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
        <div className="flex items-center gap-4 2xl:gap-6 min-w-0 shrink-0">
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

          {/* Full single-line nav only at xl (1280px+) so phone landscape & tablets never collide */}
          <nav className="hidden xl:flex items-center gap-4 2xl:gap-5 shrink-0">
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
              href="/explore"
              className={navLinkClass(pathname === "/explore")}
            >
              Explore
            </Link>
            <Link
              href="/why-cinemontage"
              className={navLinkClass(pathname === "/why-cinemontage")}
            >
              Why CineMontage
            </Link>
          </nav>
        </div>

        {/* Desktop Right Controls (xl: 1280px+) */}
        <div className="hidden xl:flex items-center gap-2 shrink-0">
          <form onSubmit={handleSearch} className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search..."
              className="w-32 2xl:w-44 rounded-full border border-white/10 bg-white/5 pl-8 pr-3 py-1.5 text-xs 2xl:text-sm text-white placeholder-zinc-400 focus:w-44 2xl:focus:w-56 focus:border-yellow-400/60 focus:bg-black/60 focus:outline-none transition-all"
            />
          </form>

          {/* Dark / Light Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/5 text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-300 transition cursor-pointer shrink-0"
            title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
            aria-label={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
          >
            {theme === "dark" ? (
              <Sun className="h-3.5 w-3.5 text-yellow-300" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-indigo-300" />
            )}
          </button>

          {!loading && user ? (
            <div className="flex items-center gap-2">
              {user.role === "ADMIN" && (
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-1.5 rounded-full border border-yellow-400/40 bg-yellow-400/15 px-3 py-1.5 text-xs font-semibold text-yellow-300 hover:bg-yellow-400/25 transition whitespace-nowrap"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Admin</span>
                  <span className="hidden 2xl:inline">Studio</span>
                </Link>
              )}
              <Link
                href="/wrapped"
                className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/35 bg-indigo-500/15 px-3 py-1.5 text-xs font-bold text-indigo-200 hover:bg-indigo-500/25 transition whitespace-nowrap"
                title="Watch Diary & CineMontage Wrapped"
              >
                <Sparkles className="h-3.5 w-3.5 text-yellow-300" />
                Wrapped
              </Link>
              <NotificationBell />
              <Link
                href="/account"
                className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-zinc-200 hover:border-yellow-400/40 hover:bg-white/10 transition"
                title="Account Settings & Deletion"
              >
                <UserIcon className="h-3.5 w-3.5 text-yellow-400 shrink-0" />
                <span className="max-w-[92px] 2xl:max-w-[115px] truncate font-medium">
                  {user.name}
                </span>
              </Link>
              <button
                onClick={logout}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:border-rose-400/45 hover:bg-rose-500/15 hover:text-rose-200 transition cursor-pointer whitespace-nowrap"
                title="Sign out of your account"
                aria-label="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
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
          {/* Quick search on phone landscape & tablets only */}
          <form onSubmit={handleSearch} className="hidden md:block relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search titles..."
              className="w-44 lg:w-56 rounded-full border border-white/10 bg-white/5 pl-8 pr-3 py-1.5 text-sm text-white placeholder-zinc-400 focus:border-yellow-400/60 focus:bg-black/60 focus:outline-none transition-all"
            />
          </form>

          {/* Mobile/Tablet Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-zinc-200 hover:border-yellow-400/50 transition cursor-pointer shrink-0"
            title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
            aria-label={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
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
                className="rounded-full bg-yellow-400 px-3 py-1.5 text-xs font-bold text-black hover:bg-yellow-300 transition cursor-pointer whitespace-nowrap"
              >
                Join
              </button>
            </>
          )}
          {!loading && user && (
            <>
              <Link
                href="/wrapped"
                className="inline-flex h-9 sm:h-auto sm:px-3 sm:py-1.5 w-9 sm:w-auto items-center justify-center gap-1.5 rounded-full border border-indigo-400/35 bg-indigo-500/15 text-xs font-bold text-indigo-200 hover:bg-indigo-500/25 transition whitespace-nowrap"
                title="Watch Diary & CineMontage Wrapped"
                aria-label="Watch Diary and Wrapped"
              >
                <Sparkles className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-yellow-300 shrink-0" />
                <span className="hidden sm:inline">Wrapped</span>
              </Link>
              <NotificationBell />
              <Link
                href="/account"
                className="flex h-9 w-9 sm:w-auto sm:px-3 items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/5 text-xs text-zinc-200 hover:border-yellow-400/40 transition"
                aria-label="Account Settings"
              >
                <UserIcon className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-yellow-300 shrink-0" />
                <span className="hidden sm:inline max-w-[90px] truncate font-medium">
                  {user.name}
                </span>
              </Link>
            </>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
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
              { href: "/explore", label: "Explore All" },
              { href: "/why-cinemontage", label: "Why CineMontage" },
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
            {user ? (
              <>
                <div className="flex items-center justify-between text-xs text-zinc-400 px-1">
                  <span>
                    Signed in as{" "}
                    <strong className="text-white">{user.name}</strong>
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {user.role === "ADMIN" && (
                    <Link
                      href="/admin"
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center justify-center gap-2 rounded-xl border border-yellow-400/40 bg-yellow-400/15 py-2.5 px-3 text-sm font-bold text-yellow-300"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      Admin Studio
                    </Link>
                  )}
                  <Link
                    href="/account"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 py-2.5 px-3 text-sm font-semibold text-white"
                  >
                    <UserIcon className="h-4 w-4 text-yellow-400" />
                    Account Settings
                  </Link>
                  <button
                    type="button"
                    onClick={async () => {
                      await logout();
                      setMobileOpen(false);
                    }}
                    className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] py-2.5 px-3 text-sm font-semibold text-zinc-300 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                </div>
              </>
            ) : (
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
