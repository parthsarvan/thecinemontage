import { cookies, headers } from "next/headers";
import type { TicketRegionCode } from "./ticketLinks";

const VALID_REGIONS = new Set<TicketRegionCode>(["US", "IN", "GB", "GLOBAL"]);

function parseValidRegion(raw?: string | null): TicketRegionCode | null {
  if (!raw) return null;
  const upper = raw.trim().toUpperCase() as TicketRegionCode;
  return VALID_REGIONS.has(upper) ? upper : null;
}

/**
 * Resolves the visitor's default ticketing region on the server (zero GPS prompt, zero flicker):
 * 1. Explicit user choice cookie (`cm_region`) if they manually switched regions
 * 2. Cloudflare's automatic `CF-IPCountry` header:
 *    - `GB` -> UK
 *    - `US` -> US
 *    - `IN` -> India
 *    - Any other real country code -> Global
 * 3. Returns `null` when running locally without Cloudflare headers so client timezone fallback runs.
 */
export async function getServerTicketRegion(): Promise<TicketRegionCode | null> {
  try {
    const cookieStore = await cookies();
    const saved = parseValidRegion(cookieStore.get("cm_region")?.value);
    if (saved) return saved;
  } catch {
    // ignore outside request context
  }

  try {
    const headerStore = await headers();
    const country = (
      headerStore.get("cf-ipcountry") ||
      headerStore.get("x-vercel-ip-country") ||
      ""
    )
      .trim()
      .toUpperCase();

    if (!country || country === "XX" || country === "T1") {
      return null;
    }
    if (country === "US") return "US";
    if (country === "IN") return "IN";
    if (country === "GB") return "GB";
    // For other countries (including Apple iCloud Private Relay egress like IE),
    // return null so the client can use browser timezone as a tie-breaker before defaulting to GLOBAL.
    return null;
  } catch {
    return null;
  }
}
