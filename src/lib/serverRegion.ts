import { headers } from "next/headers";
import type { TicketRegionCode } from "./ticketLinks";

/**
 * Resolves the visitor's live ticketing region on the server from geolocation headers
 * (zero GPS prompt, zero flicker, fresh per-tab auto-detection):
 * - `GB` -> UK
 * - `US` -> US
 * - `IN` -> India
 * - Other / local dev -> `null` so the client uses browser timezone fallback before GLOBAL.
 *
 * Manual region switches are stored in `sessionStorage` on the client (scoped to the
 * current browser tab only), so every brand-new tab auto-detects from the user's live location.
 */
export async function getServerTicketRegion(): Promise<TicketRegionCode | null> {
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
