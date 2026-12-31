import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  detectDeviceCategory,
  isBotUserAgent,
  normalizePageBucket,
  normalizeReferrerHost,
  recordTrafficHits,
} from "@/lib/analytics";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const ua = request.headers.get("user-agent") ?? "";
    if (isBotUserAgent(ua)) {
      return NextResponse.json({ ok: true, ignored: "bot" });
    }

    const ip = getClientIp(request);
    const rl = checkRateLimit(`analytics-hit:${ip}`, 90, 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ ok: true, ignored: "rate_limit" });
    }

    const body = await request.json().catch(() => ({}));
    const rawPath = typeof body.path === "string" ? body.path : "/";
    const rawReferrer = typeof body.referrer === "string" ? body.referrer : "";

    const parsed = normalizePageBucket(rawPath);
    if (!parsed) {
      return NextResponse.json({ ok: true, ignored: "excluded_path" });
    }

    const entries: Array<{ kind: string; key: string }> = [
      { kind: "TOTAL", key: "all" },
      { kind: "PAGE", key: parsed.bucket },
      { kind: "DEVICE", key: detectDeviceCategory(ua) },
    ];

    if (parsed.titleSlug) {
      entries.push({ kind: "TITLE", key: parsed.titleSlug });
    }
    if (parsed.memberId) {
      entries.push({ kind: "CRITIC", key: parsed.memberId });
    }

    const cfCountry = (
      request.headers.get("cf-ipcountry") ||
      request.headers.get("x-vercel-ip-country") ||
      ""
    )
      .trim()
      .toUpperCase();
    if (
      cfCountry &&
      /^[A-Z]{2}$/.test(cfCountry) &&
      cfCountry !== "XX" &&
      cfCountry !== "T1"
    ) {
      entries.push({ kind: "COUNTRY", key: cfCountry });
    }

    const refHost = normalizeReferrerHost(rawReferrer);
    if (refHost !== "Internal") {
      entries.push({ kind: "REFERRER", key: refHost });
    }

    await recordTrafficHits(entries);

    return NextResponse.json({ ok: true });
  } catch {
    // Analytics must never surface errors to visitors
    return NextResponse.json({ ok: true });
  }
}
