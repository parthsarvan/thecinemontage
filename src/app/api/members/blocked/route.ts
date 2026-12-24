import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { blocked: [], blockedIds: [] },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const rows = await prisma.userBlock.findMany({
    where: { blockerId: user.userId },
    orderBy: { createdAt: "desc" },
    select: {
      createdAt: true,
      blocked: {
        select: { id: true, name: true },
      },
    },
  });

  return NextResponse.json(
    {
      blocked: rows.map((r) => ({
        id: r.blocked.id,
        name: r.blocked.name,
        blockedAt: r.createdAt.toISOString(),
      })),
      blockedIds: rows.map((r) => r.blocked.id),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
