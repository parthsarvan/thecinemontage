import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ unreadCount: 0, notifications: [] });
  }

  const [unreadCount, notifications] = await Promise.all([
    prisma.notification.count({
      where: { userId: user.userId, readAt: null },
    }),
    prisma.notification.findMany({
      where: { userId: user.userId },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: {
        title: {
          select: {
            slug: true,
            posterUrl: true,
            type: true,
          },
        },
      },
    }),
  ]);

  return NextResponse.json(
    {
      unreadCount,
      notifications: notifications.map((n) => ({
        id: n.id,
        type: n.type,
        heading: n.heading,
        message: n.message,
        linkSlug: n.linkSlug ?? n.title?.slug ?? null,
        posterUrl: n.title?.posterUrl ?? null,
        read: Boolean(n.readAt),
        createdAt: n.createdAt.toISOString(),
      })),
    },
    {
      headers: { "Cache-Control": "no-store" },
    }
  );
}

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const now = new Date();

    if (body.markAll) {
      await prisma.notification.updateMany({
        where: { userId: user.userId, readAt: null },
        data: { readAt: now },
      });
    } else if (typeof body.id === "string" && body.id.trim()) {
      await prisma.notification.updateMany({
        where: { id: body.id.trim(), userId: user.userId },
        data: { readAt: now },
      });
    }

    const unreadCount = await prisma.notification.count({
      where: { userId: user.userId, readAt: null },
    });

    return NextResponse.json({ ok: true, unreadCount });
  } catch (error) {
    console.error("PATCH /api/notifications error:", error);
    return NextResponse.json(
      { error: "Failed to update notifications." },
      { status: 500 }
    );
  }
}
