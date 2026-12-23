import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { toPublicTitle } from "@/lib/serializers";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ titles: [], titleIds: [] });
    }

    const items = await prisma.watchlistItem.findMany({
      where: { userId: user.userId },
      orderBy: { createdAt: "desc" },
      include: { title: true },
    });

    const titles = items.map((item) => toPublicTitle(item.title));
    return NextResponse.json(
      {
        titles,
        titleIds: titles.map((t) => t.id),
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error) {
    console.error("GET /api/watchlist error:", error);
    return NextResponse.json(
      { error: "Failed to load watchlist." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Sign in to save titles to your Watchlist." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const titleId = String(body.titleId ?? "").trim();
    if (!titleId) {
      return NextResponse.json(
        { error: "titleId is required." },
        { status: 400 }
      );
    }

    const title = await prisma.title.findUnique({
      where: { id: titleId },
      select: { id: true },
    });
    if (!title) {
      return NextResponse.json({ error: "Title not found." }, { status: 404 });
    }

    const existing = await prisma.watchlistItem.findUnique({
      where: { userId_titleId: { userId: user.userId, titleId } },
    });

    if (existing) {
      await prisma.watchlistItem.delete({ where: { id: existing.id } });
      return NextResponse.json({ inWatchlist: false });
    }

    await prisma.watchlistItem.create({
      data: { userId: user.userId, titleId },
    });

    return NextResponse.json({ inWatchlist: true });
  } catch (error) {
    console.error("POST /api/watchlist error:", error);
    return NextResponse.json(
      { error: "Failed to update watchlist." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const titleId = searchParams.get("titleId")?.trim();
    if (!titleId) {
      return NextResponse.json(
        { error: "titleId is required." },
        { status: 400 }
      );
    }

    await prisma.watchlistItem.deleteMany({
      where: { userId: user.userId, titleId },
    });

    return NextResponse.json({ inWatchlist: false });
  } catch (error) {
    console.error("DELETE /api/watchlist error:", error);
    return NextResponse.json(
      { error: "Failed to remove from watchlist." },
      { status: 500 }
    );
  }
}
