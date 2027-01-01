import { headers } from "next/headers";
import { isValidTicketRegionCode, type TicketRegionCode } from "./ticketLinks";

/**
 * Resolves the visitor's live ticketing region on the server from geolocation headers
 * (zero GPS prompt, zero flicker, fresh per-tab auto-detection across 20 global cinema markets).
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
    if (isValidTicketRegionCode(country) && country !== "GLOBAL") {
      return country;
    }
    return null;
  } catch {
    return null;
  }
}
