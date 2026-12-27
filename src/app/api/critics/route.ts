import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export function extractSafeUrls(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const matches = raw.match(/https?:\/\/[^\s,;<>()"']+/gi) ?? [];
  const unique = new Set<string>();
  for (const m of matches) {
    const cleaned = m.replace(/[.,;!?)]+$/, "");
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        unique.add(parsed.toString());
      }
    } catch {
      // ignore invalid URLs
    }
  }
  return Array.from(unique).slice(0, 3);
}

export async function GET() {
  try {
    const critics = await prisma.user.findMany({
      where: { isCritic: true },
      select: {
        id: true,
        name: true,
        avatarUrl: true,
        criticPublication: true,
        criticApprovedAt: true,
        createdAt: true,
        reviews: {
          select: { score: true },
        },
        criticApplications: {
          where: { status: "APPROVED" },
          orderBy: { reviewedAt: "desc" },
          take: 1,
          select: {
            publicationName: true,
            existingPlatforms: true,
            portfolioLinks: true,
          },
        },
      },
    });

    const ordered = [...critics].sort(
      (a, b) =>
        (a.criticApprovedAt ?? a.createdAt).getTime() -
        (b.criticApprovedAt ?? b.createdAt).getTime()
    );

    const formatted = ordered.map((c, idx) => {
      const app = c.criticApplications[0] ?? null;
      const reviewCount = c.reviews.length;
      const avgScore =
        reviewCount > 0
          ? Number(
              (
                c.reviews.reduce((sum, r) => sum + r.score, 0) / reviewCount
              ).toFixed(1)
            )
          : null;
      return {
        id: c.id,
        joinOrder: idx + 1,
        name: c.name,
        avatarUrl: c.avatarUrl ?? null,
        publication:
          c.criticPublication?.trim() ||
          app?.publicationName?.trim() ||
          "Independent Critic",
        existingPlatforms: app?.existingPlatforms?.trim() || null,
        portfolioUrls: extractSafeUrls(app?.portfolioLinks),
        reviewCount,
        avgScore,
        approvedAt: (c.criticApprovedAt ?? c.createdAt).toISOString(),
      };
    });

    return NextResponse.json({
      critics: formatted,
      total: formatted.length,
    });
  } catch (error) {
    console.error("GET /api/critics error:", error);
    return NextResponse.json(
      { error: "Failed to load approved critics." },
      { status: 500 }
    );
  }
}
