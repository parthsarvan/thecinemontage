import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

const SESSION_COOKIE_NAME = "tcm_session";
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function getJwtSecretBytes(): Uint8Array | null {
  const secret = process.env.JWT_SECRET;
  if (secret && secret.length >= 16) {
    return new TextEncoder().encode(secret);
  }
  if (process.env.NODE_ENV !== "production") {
    return new TextEncoder().encode(
      "thecinemontage-local-dev-secret-change-in-prod-2026"
    );
  }
  return null;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1. Origin/CSRF check on browser state-changing API requests (skip /api/v1/* which uses Bearer API keys, never cookies)
  if (
    pathname.startsWith("/api/") &&
    !pathname.startsWith("/api/v1/") &&
    MUTATING_METHODS.has(request.method)
  ) {
    const origin = request.headers.get("origin");
    const host = request.headers.get("host");
    if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== host) {
          return NextResponse.json(
            { error: "Cross-origin request blocked." },
            { status: 403 }
          );
        }
      } catch {
        return NextResponse.json(
          { error: "Invalid request origin." },
          { status: 403 }
        );
      }
    }
  }

  // 2. Edge-layer defense-in-depth for /api/admin/* (verifies signed ADMIN JWT before reaching route handlers)
  if (pathname.startsWith("/api/admin/")) {
    let token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (!token) {
      const authHeader = request.headers.get("authorization");
      if (authHeader?.toLowerCase().startsWith("bearer ")) {
        token = authHeader.slice(7).trim();
      }
    }

    const secretBytes = getJwtSecretBytes();
    if (!token || !secretBytes) {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    try {
      const { payload } = await jwtVerify(token, secretBytes);
      if (payload.role !== "ADMIN") {
        return NextResponse.json(
          { error: "Admin access required." },
          { status: 403 }
        );
      }
    } catch {
      return NextResponse.json(
        { error: "Invalid or expired admin session." },
        { status: 403 }
      );
    }
  }

  const response = NextResponse.next();

  // Prevent search engines & CDN/browser caches from indexing or caching private/admin routes
  if (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/api/admin") ||
    pathname.startsWith("/account")
  ) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    response.headers.set(
      "Cache-Control",
      "no-store, no-cache, must-revalidate, private, max-age=0"
    );
    response.headers.set("Pragma", "no-cache");
  }

  return response;
}

export const config = {
  matcher: ["/api/:path*", "/admin/:path*", "/account/:path*"],
};
