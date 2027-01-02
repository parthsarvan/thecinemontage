import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  CRITIC_API_DAILY_WRITE_LIMIT,
  generateCriticApiKeyRaw,
} from "@/lib/criticApi";

export const dynamic = "force-dynamic";

function getUtcDayStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export async function GET() {
  try {
    const session = await getCurrentUser();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const utcDayStart = getUtcDayStart();
    const [keys, todayCounts, recentSubmissions] = await Promise.all([
      prisma.criticApiKey.findMany({
        orderBy: [{ createdAt: "desc" }],
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              criticPublication: true,
              isCritic: true,
            },
          },
          _count: {
            select: { submissions: true },
          },
        },
      }),
      prisma.criticApiSubmission.groupBy({
        by: ["apiKeyId"],
        where: { createdAt: { gte: utcDayStart } },
        _count: { id: true },
      }),
      prisma.criticApiSubmission.findMany({
        orderBy: [{ createdAt: "desc" }],
        take: 20,
        include: {
          user: {
            select: { name: true, criticPublication: true },
          },
          apiKey: {
            select: { label: true, keyPrefix: true },
          },
          title: {
            select: { slug: true, title: true },
          },
        },
      }),
    ]);

    const todayMap = new Map<string, number>();
    for (const row of todayCounts) {
      todayMap.set(row.apiKeyId, row._count.id);
    }

    // Active keys first, revoked keys below
    keys.sort((a, b) => {
      const aRev = a.revokedAt ? 1 : 0;
      const bRev = b.revokedAt ? 1 : 0;
      if (aRev !== bRev) return aRev - bRev;
      return b.createdAt.getTime() - a.createdAt.getTime();
    });

    return NextResponse.json({
      dailyWriteLimit: CRITIC_API_DAILY_WRITE_LIMIT,
      keys: keys.map((k) => ({
        id: k.id,
        userId: k.userId,
        criticName: k.user.name,
        criticEmail: k.user.email,
        criticPublication: k.user.criticPublication,
        criticActive: k.user.isCritic,
        label: k.label,
        keyPrefix: k.keyPrefix,
        mode: k.mode,
        totalSubmissions: k._count.submissions,
        todayWrites: todayMap.get(k.id) ?? 0,
        lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
        revokedAt: k.revokedAt?.toISOString() ?? null,
        createdAt: k.createdAt.toISOString(),
      })),
      recentSubmissions: recentSubmissions.map((s) => ({
        id: s.id,
        criticName: s.user.name,
        criticPublication: s.user.criticPublication,
        keyLabel: s.apiKey.label,
        keyPrefix: s.apiKey.keyPrefix,
        rawTitle: s.rawTitle,
        imdbId: s.imdbId,
        tmdbId: s.tmdbId,
        mediaType: s.mediaType,
        seasonNumber: s.seasonNumber,
        score: s.score,
        status: s.status,
        statusMessage: s.statusMessage,
        titleSlug: s.title?.slug ?? null,
        matchedTitle: s.title?.title ?? null,
        createdAt: s.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error("GET /api/admin/critics/api-keys error:", error);
    return NextResponse.json(
      { error: "Failed to load critic API keys." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await getCurrentUser();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const userId = String(body.userId || "").trim();
    const label = String(body.label || "Production Studio").trim().slice(0, 80);
    const requestedMode = String(body.mode || "DRY_RUN_ONLY").toUpperCase();
    const mode = requestedMode === "LIVE" ? "LIVE" : "DRY_RUN_ONLY";

    if (!userId) {
      return NextResponse.json({ error: "Select an Approved Critic." }, { status: 400 });
    }
    if (!label) {
      return NextResponse.json({ error: "Provide a key label." }, { status: 400 });
    }

    const critic = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, isCritic: true, criticPublication: true },
    });
    if (!critic || !critic.isCritic) {
      return NextResponse.json(
        { error: "API keys can only be issued to active Approved Critics." },
        { status: 400 }
      );
    }

    const { rawKey, keyPrefix, keyHash } = generateCriticApiKeyRaw();
    const created = await prisma.criticApiKey.create({
      data: {
        userId: critic.id,
        label,
        keyPrefix,
        keyHash,
        mode,
      },
    });

    return NextResponse.json(
      {
        rawKey, // Shown ONCE to Admin — never retrievable again!
        key: {
          id: created.id,
          userId: created.userId,
          criticName: critic.name,
          criticPublication: critic.criticPublication,
          label: created.label,
          keyPrefix: created.keyPrefix,
          mode: created.mode,
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/admin/critics/api-keys error:", error);
    return NextResponse.json(
      { error: "Failed to generate critic API key." },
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
      return NextResponse.json({ error: "Missing key id." }, { status: 400 });
    }

    const existing = await prisma.criticApiKey.findUnique({
      where: { id },
      select: { id: true, revokedAt: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "API key not found." }, { status: 404 });
    }

    if (action === "REVOKE") {
      await prisma.criticApiKey.update({
        where: { id },
        data: { revokedAt: new Date() },
      });
      return NextResponse.json({ ok: true, action: "REVOKE" });
    }

    if (existing.revokedAt) {
      return NextResponse.json(
        { error: "Revoked keys cannot be re-enabled. Generate a new key instead." },
        { status: 400 }
      );
    }

    if (action === "SET_LIVE") {
      await prisma.criticApiKey.update({
        where: { id },
        data: { mode: "LIVE" },
      });
      return NextResponse.json({ ok: true, mode: "LIVE" });
    }

    if (action === "SET_DRY_RUN") {
      await prisma.criticApiKey.update({
        where: { id },
        data: { mode: "DRY_RUN_ONLY" },
      });
      return NextResponse.json({ ok: true, mode: "DRY_RUN_ONLY" });
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch (error) {
    console.error("PATCH /api/admin/critics/api-keys error:", error);
    return NextResponse.json(
      { error: "Failed to update critic API key." },
      { status: 500 }
    );
  }
}
