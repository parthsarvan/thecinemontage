import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { toPublicTitle } from "@/lib/serializers";

export const dynamic = "force-dynamic";

const VALID_VENUES = new Set(["IMAX", "THEATER", "COUCH"]);

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { entries: [], byTitleId: {} },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const rows = await prisma.watchDiaryEntry.findMany({
    where: { userId: user.userId },
    orderBy: { watchedOn: "desc" },
    include: { title: true },
  });

  const entries = rows.map((r) => ({
    id: r.id,
    titleId: r.titleId,
    venue: r.venue as "IMAX" | "THEATER" | "COUCH",
    watchedOn: r.watchedOn.toISOString(),
    title: toPublicTitle(r.title),
  }));

  const byTitleId: Record<string, { venue: string; watchedOn: string }> = {};
  for (const e of entries) {
    byTitleId[e.titleId] = { venue: e.venue, watchedOn: e.watchedOn };
  }

  return NextResponse.json(
    { entries, byTitleId },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in to log your Watch Diary." },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
    const titleId = String(body.titleId || "").trim();
    const rawVenue = String(body.venue || "COUCH").toUpperCase();
    const venue = VALID_VENUES.has(rawVenue) ? rawVenue : "COUCH";
    const watchedOn = body.watchedOn ? new Date(body.watchedOn) : new Date();
    const safeDate = Number.isNaN(watchedOn.getTime()) ? new Date() : watchedOn;

    if (!titleId) {
      return NextResponse.json({ error: "titleId is required" }, { status: 400 });
    }

    const entry = await prisma.watchDiaryEntry.upsert({
      where: {
        userId_titleId: {
          userId: user.userId,
          titleId,
        },
      },
      update: {
        venue,
        watchedOn: safeDate,
      },
      create: {
        userId: user.userId,
        titleId,
        venue,
        watchedOn: safeDate,
      },
    });

    return NextResponse.json(
      {
        entry: {
          id: entry.id,
          titleId: entry.titleId,
          venue: entry.venue,
          watchedOn: entry.watchedOn.toISOString(),
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Could not save Watch Diary entry." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const titleId = req.nextUrl.searchParams.get("titleId")?.trim();
  if (!titleId) {
    return NextResponse.json({ error: "titleId is required" }, { status: 400 });
  }

  await prisma.watchDiaryEntry.deleteMany({
    where: { userId: user.userId, titleId },
  });

  return NextResponse.json(
    { removed: true },
    { headers: { "Cache-Control": "no-store" } }
  );
}
