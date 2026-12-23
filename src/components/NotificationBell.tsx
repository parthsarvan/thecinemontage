"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, Sparkles } from "lucide-react";
import { useAuth } from "./AuthProvider";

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

export function NotificationBell() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<NotificationDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setUnreadCount(Number(data.unreadCount ?? 0));
      setItems(data.notifications ?? []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      setItems([]);
      setOpen(false);
      return;
    }
    loadNotifications();
  }, [user, loadNotifications]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      loadNotifications();
    }
  };

  const handleMarkRead = async (id: string) => {
    setItems((prev) =>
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
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    }).catch(() => {});
  };

  if (!user) return null;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-zinc-200 hover:border-yellow-400/50 hover:bg-white/10 hover:text-yellow-300 transition cursor-pointer"
        aria-label="Notifications"
        title="Review Alerts"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-yellow-400 px-1 text-[10px] font-black text-black shadow">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2.5 w-80 sm:w-96 overflow-hidden rounded-2xl border border-white/15 bg-[#0e111b]/98 shadow-2xl shadow-black/80 backdrop-blur-xl z-50">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-yellow-300">
              <Sparkles className="h-3.5 w-3.5" />
              Review Alerts
            </span>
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

          <div className="max-h-96 overflow-y-auto divide-y divide-white/5">
            {loading && items.length === 0 ? (
              <div className="py-10 text-center text-xs text-zinc-400">
                Checking alerts...
              </div>
            ) : items.length === 0 ? (
              <div className="px-5 py-10 text-center space-y-1.5">
                <Bell className="mx-auto h-6 w-6 text-zinc-600" />
                <p className="text-xs font-bold text-zinc-300">
                  No alerts yet
                </p>
                <p className="text-[11px] text-zinc-500 leading-relaxed">
                  Tap <strong className="text-yellow-300">Notify Me</strong> on
                  any Coming Soon movie or TV series and we&apos;ll alert you
                  the moment The Founder&apos;s Cut verdict drops.
                </p>
              </div>
            ) : (
              items.map((n) => {
                const href = n.linkSlug ? `/title/${n.linkSlug}` : "/";
                return (
                  <Link
                    key={n.id}
                    href={href}
                    onClick={() => {
                      if (!n.read) handleMarkRead(n.id);
                      setOpen(false);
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
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-yellow-400/15 text-yellow-300 shrink-0">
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
        </div>
      )}
    </div>
  );
}
