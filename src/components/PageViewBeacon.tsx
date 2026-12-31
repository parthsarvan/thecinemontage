"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * Lightweight, 100% cookieless, privacy-first pageview beacon.
 * Fires once per client navigation after render, ignoring /admin paths.
 * Stores zero cookies, zero IP addresses, and zero personal identifiers.
 */
export function PageViewBeacon() {
  const pathname = usePathname();
  const lastTrackedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || pathname.startsWith("/admin")) return;
    if (lastTrackedRef.current === pathname) return;
    const isInitialLoad = lastTrackedRef.current === null;
    lastTrackedRef.current = pathname;

    const payload = JSON.stringify({
      path: pathname,
      referrer: isInitialLoad ? document.referrer || "" : "",
    });

    try {
      if (typeof navigator !== "undefined" && navigator.sendBeacon) {
        const blob = new Blob([payload], { type: "application/json" });
        navigator.sendBeacon("/api/analytics/hit", blob);
      } else {
        fetch("/api/analytics/hit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload,
          keepalive: true,
        }).catch(() => {});
      }
    } catch {
      // Never impact user experience
    }
  }, [pathname]);

  return null;
}
