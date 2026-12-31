import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { resolvePublicCriticLinks } from "@/lib/critics";
import { snapToSteppedScale } from "@/lib/scoring";

export const dynamic = "force-dynamic";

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
        criticProfileLinks: true,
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
          ? snapToSteppedScale(
              c.reviews.reduce((sum, r) => sum + r.score, 0) / reviewCount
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
        // Keep existingPlatforms private for accreditation verification only (never display competitor names publicly)
        existingPlatforms: null,
        portfolioUrls: resolvePublicCriticLinks(
          c.criticProfileLinks,
          app?.portfolioLinks,
          4
        ).map((item) => item.url),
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
