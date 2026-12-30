import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { extractVerifiedImportDomains } from "@/lib/criticImporter";
import {
  extractPublicCriticUrls,
  formatCriticLinkLabel,
  resolvePublicCriticLinks,
} from "@/lib/critics";

export async function GET() {
  try {
    const session = await getCurrentUser();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const [applications, approvedCritics] = await Promise.all([
      prisma.criticApplication.findMany({
        orderBy: [{ createdAt: "desc" }],
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              emailVerified: true,
              isCritic: true,
              criticPublication: true,
              _count: { select: { reviews: true } },
            },
          },
        },
      }),
      prisma.user.findMany({
        where: { isCritic: true },
        orderBy: { criticApprovedAt: "desc" },
        select: {
          id: true,
          name: true,
          email: true,
          criticPublication: true,
          criticApprovedAt: true,
          criticBio: true,
          criticProfileLinks: true,
          pendingCriticLinks: true,
          pendingCriticLinksAt: true,
          criticApplications: {
            where: { status: "APPROVED" },
            orderBy: { reviewedAt: "desc" },
            take: 1,
            select: { portfolioLinks: true },
          },
          _count: { select: { reviews: true } },
        },
      }),
    ]);

    // Put PENDING applications first
    applications.sort((a, b) => {
      if (a.status === "PENDING" && b.status !== "PENDING") return -1;
      if (a.status !== "PENDING" && b.status === "PENDING") return 1;
      return b.createdAt.getTime() - a.createdAt.getTime();
    });

    return NextResponse.json({
      applications: applications.map((a) => ({
        id: a.id,
        userId: a.userId,
        userName: a.user.name,
        userEmail: a.user.email,
        userVerified: a.user.emailVerified,
        userIsCritic: a.user.isCritic,
        userReviewCount: a.user._count.reviews,
        publicationName: a.publicationName,
        existingPlatforms: a.existingPlatforms,
        portfolioLinks: a.portfolioLinks,
        verifiedImportDomains: extractVerifiedImportDomains(a.portfolioLinks),
        bio: a.bio,
        status: a.status,
        adminNotes: a.adminNotes,
        reviewedAt: a.reviewedAt?.toISOString() ?? null,
        createdAt: a.createdAt.toISOString(),
      })),
      approvedCritics: approvedCritics.map((c) => {
        const liveLinks = resolvePublicCriticLinks(
          c.criticProfileLinks,
          c.criticApplications[0]?.portfolioLinks,
          6
        );
        const pendingLinks =
          c.pendingCriticLinks !== null
            ? extractPublicCriticUrls(c.pendingCriticLinks, 6).map((url) => ({
                url,
                label: formatCriticLinkLabel(url),
              }))
            : [];
        return {
          userId: c.id,
          name: c.name,
          email: c.email,
          publication: c.criticPublication,
          approvedAt: c.criticApprovedAt?.toISOString() ?? null,
          reviewCount: c._count.reviews,
          criticBio: c.criticBio ?? null,
          liveLinks,
          hasPendingLinks: c.pendingCriticLinks !== null,
          pendingLinks,
          pendingLinksAt: c.pendingCriticLinksAt?.toISOString() ?? null,
        };
      }),
    });
  } catch (error) {
    console.error("GET /api/admin/critics error:", error);
    return NextResponse.json(
      { error: "Failed to load critic applications." },
      { status: 500 }
    );
  }
}
