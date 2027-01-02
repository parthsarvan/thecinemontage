import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { attachPendingCriticImportsForTitle } from "@/lib/criticImporter";

export async function GET() {
  try {
    const session = await getCurrentUser();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const pending = await prisma.pendingCriticImport.findMany({
      where: { status: "PENDING" },
      orderBy: [{ createdAt: "desc" }],
      take: 150,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            criticPublication: true,
            isCritic: true,
          },
        },
      },
    });

    return NextResponse.json({
      items: pending.map((item) => ({
        id: item.id,
        userId: item.userId,
        criticName: item.user.name,
        criticPublication: item.user.criticPublication,
        sourceUrl: item.sourceUrl,
        rawTitle: item.rawTitle,
        extractedTitle: item.extractedTitle,
        mediaType: item.mediaType,
        seasonNumber: item.seasonNumber,
        releaseYear: item.releaseYear,
        imdbId: item.imdbId,
        tmdbId: item.tmdbId,
        origin: item.origin,
        originalRating: item.originalRating,
        score: item.score,
        excerpt: item.excerpt,
        publishedAt: item.publishedAt?.toISOString() ?? null,
        createdAt: item.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error("GET /api/admin/critic-imports error:", error);
    return NextResponse.json(
      { error: "Failed to load pending critic title requests." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await getCurrentUser();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const id = String(body.id || "").trim();
    const action = String(body.action || "").toUpperCase();

    if (!id) {
      return NextResponse.json({ error: "Missing queue item ID." }, { status: 400 });
    }

    if (action === "DISMISS") {
      await prisma.pendingCriticImport.update({
        where: { id },
        data: { status: "DISMISSED" },
      });
      await prisma.criticApiSubmission.updateMany({
        where: { pendingImportId: id },
        data: {
          status: "DISMISSED",
          statusMessage: "Dismissed by editorial team.",
        },
      });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch (error) {
    console.error("PATCH /api/admin/critic-imports error:", error);
    return NextResponse.json(
      { error: "Failed to update queued item." },
      { status: 500 }
    );
  }
}

/**
 * Re-scans all PENDING critic imports against titles already in the catalog
 * (useful if you added titles via a script or bulk backfill!) and auto-attaches matches.
 */
export async function POST() {
  try {
    const session = await getCurrentUser();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const pendingCount = await prisma.pendingCriticImport.count({
      where: { status: "PENDING" },
    });
    if (pendingCount === 0) {
      return NextResponse.json({ ok: true, attachedTotal: 0 });
    }

    const allTitles = await prisma.title.findMany({
      select: {
        id: true,
        title: true,
        type: true,
        releaseYear: true,
        imdbId: true,
        tmdbId: true,
        seasons: true,
      },
    });

    let attachedTotal = 0;
    for (const t of allTitles) {
      attachedTotal += await attachPendingCriticImportsForTitle(t);
    }

    return NextResponse.json({ ok: true, attachedTotal });
  } catch (error) {
    console.error("POST /api/admin/critic-imports error:", error);
    return NextResponse.json(
      { error: "Failed to sync queued critic reviews." },
      { status: 500 }
    );
  }
}
