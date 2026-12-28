import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  getApprovedCriticScopes,
  isUrlAllowedForScopes,
  scanCriticWebsiteFeed,
  validateSafeExternalUrl,
} from "@/lib/criticImporter";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: user.userId },
      select: { isCritic: true, role: true },
    });

    if (!dbUser?.isCritic && dbUser?.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only Approved Critics can import reviews from a website feed." },
        { status: 403 }
      );
    }

    const limit = checkRateLimit(`critic-scan:${user.userId}`, 12, 15 * 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many feed scans. Please wait a few minutes and try again." },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        }
      );
    }

    const body = await request.json().catch(() => ({}));
    const url = typeof body.url === "string" ? body.url.trim() : "";
    const maxPosts = Number(body.maxPosts ?? 100);
    const offset = Number(body.offset ?? 0);

    // Layer 1 Security Lock: Critic can ONLY scan their verified personal domain(s)
    // or their verified personal author page (/author/<slug>/) approved on their application!
    const parsedUrl = validateSafeExternalUrl(url);
    if (dbUser.role !== "ADMIN") {
      const allowedScopes = await getApprovedCriticScopes(user.userId);
      if (allowedScopes.length === 0) {
        return NextResponse.json(
          {
            error:
              "No verified publication website or author feed is linked to your Approved Critic profile yet. Reply to your welcome email with your site or author page URL so we can verify it.",
          },
          { status: 403 }
        );
      }
      if (!isUrlAllowedForScopes(parsedUrl, allowedScopes, false)) {
        return NextResponse.json(
          {
            error: `Source lock: You can only import reviews from your verified publication or author page (${allowedScopes.map((s) => s.label).join(", ")}).`,
          },
          { status: 403 }
        );
      }
    }

    const result = await scanCriticWebsiteFeed({
      userId: user.userId,
      url: parsedUrl.toString(),
      maxPosts: Number.isFinite(maxPosts) ? maxPosts : 100,
      offset: Number.isFinite(offset) ? offset : 0,
    });

    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to scan review feed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
