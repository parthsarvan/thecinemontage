import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  extractPublicCriticUrls,
  extractSafeUrls,
  formatCriticLinkLabel,
} from "@/lib/critics";

export async function PATCH(request: Request) {
  try {
    const session = await getCurrentUser();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const userId = String(body.userId ?? "").trim();
    const action = String(body.action ?? "").toUpperCase();

    if (!userId) {
      return NextResponse.json(
        { error: "Critic userId is required." },
        { status: 400 }
      );
    }
    if (action !== "APPROVE" && action !== "DECLINE" && action !== "UPDATE") {
      return NextResponse.json(
        { error: "Action must be APPROVE, DECLINE, or UPDATE." },
        { status: 400 }
      );
    }

    const critic = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        isCritic: true,
        pendingCriticLinks: true,
        criticApplications: {
          where: { status: "APPROVED" },
          orderBy: { reviewedAt: "desc" },
          take: 1,
          select: { id: true, portfolioLinks: true },
        },
      },
    });

    if (!critic || !critic.isCritic) {
      return NextResponse.json(
        { error: "Approved critic not found." },
        { status: 404 }
      );
    }

    if (action === "DECLINE") {
      await prisma.user.update({
        where: { id: critic.id },
        data: {
          pendingCriticLinks: null,
          pendingCriticLinksAt: null,
        },
      });
      return NextResponse.json({ ok: true, action: "DECLINE" });
    }

    const rawSource =
      action === "UPDATE"
        ? String(body.links ?? "")
        : typeof body.links === "string"
          ? body.links
          : critic.pendingCriticLinks ?? "";

    const approvedUrls = extractPublicCriticUrls(rawSource, 6);
    const storedText = approvedUrls.join("\n");

    await prisma.user.update({
      where: { id: critic.id },
      data: {
        criticProfileLinks: storedText,
        pendingCriticLinks: null,
        pendingCriticLinksAt: null,
      },
    });

    // Also merge newly approved domains into the critic's approved application portfolioLinks
    // so their domain-locked Critic Importer automatically recognizes any newly added site/YouTube.
    const latestApp = critic.criticApplications[0];
    if (latestApp && approvedUrls.length > 0) {
      const existingAll = extractSafeUrls(latestApp.portfolioLinks, 30);
      const existingLower = new Set(existingAll.map((u) => u.toLowerCase()));
      const additions = approvedUrls.filter(
        (u) => !existingLower.has(u.toLowerCase())
      );
      if (additions.length > 0) {
        const merged = [latestApp.portfolioLinks.trim(), ...additions]
          .filter(Boolean)
          .join("\n");
        await prisma.criticApplication.update({
          where: { id: latestApp.id },
          data: { portfolioLinks: merged },
        });
      }
    }

    return NextResponse.json({
      ok: true,
      action,
      liveLinks: approvedUrls.map((url) => ({
        url,
        label: formatCriticLinkLabel(url),
      })),
    });
  } catch (error) {
    console.error("PATCH /api/admin/critics/links error:", error);
    return NextResponse.json(
      { error: "Failed to update critic profile links." },
      { status: 500 }
    );
  }
}
