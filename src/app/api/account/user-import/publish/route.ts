import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  publishUserImportItems,
  type PublishUserImportItem,
  type UnmatchedCriticCsvItem,
} from "@/lib/userImporter";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const rl = checkRateLimit(
    `user-import-publish:${session.userId}:${getClientIp(req)}`,
    10,
    10 * 60_000
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many import requests. Please wait a few minutes." },
      { status: 429 }
    );
  }

  try {
    const body = (await req.json()) as {
      items?: PublishUserImportItem[];
      unmatchedToQueue?: UnmatchedCriticCsvItem[];
      overwriteExisting?: boolean;
      confirmedScale?: boolean;
    };

    if (!body.confirmedScale) {
      return NextResponse.json(
        {
          error:
            "Please confirm that you reviewed your converted 0–5 scores before publishing.",
        },
        { status: 400 }
      );
    }

    const hasItems = Array.isArray(body.items) && body.items.length > 0;
    const hasUnmatched =
      Array.isArray(body.unmatchedToQueue) && body.unmatchedToQueue.length > 0;
    if (!hasItems && !hasUnmatched) {
      return NextResponse.json(
        { error: "Select at least one matched title to import." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { id: true, isCritic: true },
    });
    if (!user) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    const summary = await publishUserImportItems({
      userId: user.id,
      isCritic: user.isCritic,
      overwriteExisting: Boolean(body.overwriteExisting),
      items: Array.isArray(body.items) ? body.items : [],
      unmatchedToQueue: user.isCritic ? body.unmatchedToQueue : undefined,
    });

    return NextResponse.json({ summary });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to publish imported reviews.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
