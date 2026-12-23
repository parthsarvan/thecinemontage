import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { toPublicTitle } from "@/lib/serializers";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ titleIds: [], titles: [] });
  }

  const interests = await prisma.upcomingInterest.findMany({
    where: { userId: user.userId },
    include: { title: true },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({
    titleIds: interests.map((i) => i.titleId),
    titles: interests.map((i) => toPublicTitle(i.title)),
  });
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Sign in to get notified when this review goes live." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const titleId = String(body.titleId ?? "").trim();
    if (!titleId) {
      return NextResponse.json(
        { error: "Title ID is required." },
        { status: 400 }
      );
    }

    const title = await prisma.title.findUnique({
      where: { id: titleId },
      select: { id: true, isUpcoming: true },
    });
    if (!title) {
      return NextResponse.json({ error: "Title not found." }, { status: 404 });
    }

    const existing = await prisma.upcomingInterest.findUnique({
      where: {
        userId_titleId: { userId: user.userId, titleId },
      },
    });

    let interested = false;
    if (existing) {
      await prisma.upcomingInterest.delete({ where: { id: existing.id } });
      interested = false;
    } else {
      await prisma.upcomingInterest.create({
        data: { userId: user.userId, titleId },
      });
      interested = true;
    }

    const notifyCount = await prisma.upcomingInterest.count({
      where: { titleId },
    });

    await prisma.title.update({
      where: { id: titleId },
      data: { notifyCount },
    });

    return NextResponse.json({ interested, notifyCount });
  } catch (error) {
    console.error("POST /api/upcoming/notify error:", error);
    return NextResponse.json(
      { error: "Failed to update notification alert." },
      { status: 500 }
    );
  }
}
