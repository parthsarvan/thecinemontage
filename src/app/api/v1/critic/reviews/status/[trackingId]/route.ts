import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  authenticateCriticApiKey,
  checkApiBurstRateLimit,
  serializeSubmissionStatus,
} from "@/lib/criticApi";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ trackingId: string }> }
) {
  try {
    const authResult = await authenticateCriticApiKey(request);
    if (!authResult.ok) {
      return NextResponse.json(
        { error: authResult.error, code: authResult.code },
        { status: authResult.status }
      );
    }
    const { apiKey, user } = authResult.auth;

    const burst = checkApiBurstRateLimit(apiKey.id, true);
    if (!burst.allowed) {
      return NextResponse.json(
        { error: burst.error, code: burst.code },
        {
          status: 429,
          headers: { "Retry-After": String(burst.retryAfterSeconds) },
        }
      );
    }

    const { trackingId } = await context.params;
    const cleanId = (trackingId || "").trim();
    if (!cleanId || cleanId.length > 64) {
      return NextResponse.json(
        { error: "Invalid trackingId.", code: "INVALID_TRACKING_ID" },
        { status: 400 }
      );
    }

    // Strict ownership scope: critic can ONLY read their own submissions
    const submission = await prisma.criticApiSubmission.findFirst({
      where: {
        id: cleanId,
        userId: user.id,
      },
      include: {
        title: {
          select: {
            id: true,
            slug: true,
            title: true,
            type: true,
            releaseYear: true,
          },
        },
      },
    });

    if (!submission) {
      return NextResponse.json(
        { error: "Submission trackingId not found.", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    return NextResponse.json(serializeSubmissionStatus(submission));
  } catch (error) {
    console.error("GET /api/v1/critic/reviews/status/[trackingId] error:", error);
    return NextResponse.json(
      { error: "Failed to check submission status.", code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}
