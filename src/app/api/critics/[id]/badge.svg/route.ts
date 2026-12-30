import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { formatScore, snapToSteppedScale } from "@/lib/scoring";

export const dynamic = "force-dynamic";

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1).trimEnd()}…`;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || id.length > 64) {
    return new NextResponse("Not found", { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const isLight = searchParams.get("theme") === "light";

  const critic = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      isCritic: true,
      criticPublication: true,
      reviews: {
        select: { score: true },
      },
    },
  });

  if (!critic || !critic.isCritic) {
    return new NextResponse("Critic not found", { status: 404 });
  }

  const verdictCount = critic.reviews.length;
  const avgScore =
    verdictCount > 0
      ? snapToSteppedScale(
          critic.reviews.reduce((sum, r) => sum + r.score, 0) / verdictCount
        )
      : null;

  const displayName = escapeXml(truncateText(critic.name.trim(), 28));
  const rawPub = critic.criticPublication?.trim() || "";
  const showPub =
    rawPub.length > 0 && rawPub.toLowerCase() !== critic.name.trim().toLowerCase();
  const displayPub = showPub ? escapeXml(truncateText(rawPub, 34)) : "";

  const statsLine =
    avgScore !== null
      ? `${verdictCount.toLocaleString()} ${verdictCount === 1 ? "Verdict" : "Verdicts"} · Avg ${formatScore(avgScore)}/5`
      : `${verdictCount.toLocaleString()} ${verdictCount === 1 ? "Verdict" : "Verdicts"}`;

  // Palette (dark cinema vs crisp light blog badge)
  const bgStart = isLight ? "#ffffff" : "#151226";
  const bgEnd = isLight ? "#f8fafc" : "#0b0d16";
  const borderColor = isLight ? "#d8b4fe" : "#581c87";
  const titleColor = isLight ? "#0f172a" : "#ffffff";
  const subColor = isLight ? "#64748b" : "#a1a1aa";
  const brandColor = isLight ? "#b45309" : "#facc15";
  const pillBg = isLight ? "#f3e8ff" : "#3b1764";
  const pillBorder = isLight ? "#c084fc" : "#7e22ce";
  const pillText = isLight ? "#6b21a8" : "#e9d5ff";
  const statPillBg = isLight ? "#fef9c3" : "#1c1f2e";
  const statPillText = isLight ? "#854d0e" : "#fde047";

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="340" height="88" viewBox="0 0 340 88" role="img" aria-label="${displayName} — Approved Critic on theCineMontage">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bgStart}" />
      <stop offset="100%" stop-color="${bgEnd}" />
    </linearGradient>
  </defs>
  <rect x="0.75" y="0.75" width="338.5" height="86.5" rx="14" fill="url(#bg)" stroke="${borderColor}" stroke-width="1.5" />
  <rect x="14" y="13" width="132" height="19" rx="9.5" fill="${pillBg}" stroke="${pillBorder}" stroke-width="0.8" />
  <text x="23" y="26" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-size="9.5" font-weight="800" letter-spacing="0.6" fill="${pillText}">★ APPROVED CRITIC</text>
  <text x="326" y="26" text-anchor="end" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-size="10.5" font-weight="800" fill="${brandColor}">theCineMontage</text>
  <text x="15" y="51" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-size="16" font-weight="800" fill="${titleColor}">${displayName}</text>
  ${
    displayPub
      ? `<text x="15" y="68" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-size="11" font-weight="600" fill="${subColor}">${displayPub}</text>`
      : `<text x="15" y="68" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-size="11" font-weight="600" fill="${subColor}">Independent Film &amp; TV Critic</text>`
  }
  <rect x="196" y="54" width="130" height="22" rx="7" fill="${statPillBg}" />
  <text x="261" y="69" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-size="10.5" font-weight="800" fill="${statPillText}">${escapeXml(statsLine)}</text>
</svg>`;

  return new NextResponse(svg, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=600",
    },
  });
}
