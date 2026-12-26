import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { isValidSteppedScore, snapToSteppedScale } from "@/lib/scoring";
import { toPublicTitle, toRoomReviewDTO } from "@/lib/serializers";
import { checkRateLimit } from "@/lib/rate-limit";

async function recalculateRoomMetrics(titleId: string) {
  const allReviews = await prisma.roomReview.findMany({
    where: { titleId },
    select: { score: true },
  });

  const count = allReviews.length;
  const roomScore =
    count === 0
      ? null
      : snapToSteppedScale(
          allReviews.reduce((acc, r) => acc + r.score, 0) / count
        );

  return prisma.title.update({
    where: { id: titleId },
    data: {
      roomScore,
      roomReviewCount: count,
    },
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Sign in or create an account to post in The Room." },
        { status: 401 }
      );
    }

    const limit = checkRateLimit(`review:${user.userId}`, 30, 15 * 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many review updates. Please try again shortly." },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        }
      );
    }

    const { slug } = await context.params;
    const title = await prisma.title.findUnique({ where: { slug } });
    if (!title) {
      return NextResponse.json({ error: "Title not found." }, { status: 404 });
    }
    if (title.isUpcoming) {
      return NextResponse.json(
        {
          error:
            "This title hasn't released yet — tap Notify Me to review it in The Room once it's out!",
        },
        { status: 400 }
      );
    }

    const body = await request.json();
    const numericScore = Number(body.score);
    if (Number.isNaN(numericScore) || !isValidSteppedScore(numericScore)) {
      return NextResponse.json(
        { error: "Please select a valid score from the CineMontage scale." },
        { status: 400 }
      );
    }

    const commentRaw = typeof body.comment === "string" ? body.comment.trim() : "";
    const comment = commentRaw.length > 0 ? commentRaw.slice(0, 1500) : null;

    const review = await prisma.roomReview.upsert({
      where: {
        titleId_userId: {
          titleId: title.id,
          userId: user.userId,
        },
      },
      update: {
        score: numericScore,
        comment,
      },
      create: {
        titleId: title.id,
        userId: user.userId,
        score: numericScore,
        comment,
      },
      include: {
        user: { select: { name: true, emailVerified: true } },
      },
    });

    const updatedTitle = await recalculateRoomMetrics(title.id);

    return NextResponse.json({
      review: toRoomReviewDTO(review),
      title: toPublicTitle(updatedTitle),
    });
  } catch (error) {
    console.error("POST /api/titles/[slug]/reviews error:", error);
    return NextResponse.json(
      { error: "Failed to save your review." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const limit = checkRateLimit(`review:${user.userId}`, 30, 15 * 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many review updates. Please try again shortly." },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        }
      );
    }

    const { slug } = await context.params;
    const title = await prisma.title.findUnique({ where: { slug } });
    if (!title) {
      return NextResponse.json({ error: "Title not found." }, { status: 404 });
    }
    if (title.isUpcoming) {
      return NextResponse.json(
        {
          error:
            "This title hasn't released yet — tap Notify Me to review it in The Room once it's out!",
        },
        { status: 400 }
      );
    }

    const { searchParams } = new URL(request.url);
    const reviewId = searchParams.get("reviewId");

    if (reviewId && user.role === "ADMIN") {
      await prisma.roomReview.deleteMany({
        where: { id: reviewId, titleId: title.id },
      });
    } else {
      await prisma.roomReview.deleteMany({
        where: { titleId: title.id, userId: user.userId },
      });
    }

    const updatedTitle = await recalculateRoomMetrics(title.id);

    return NextResponse.json({
      ok: true,
      title: toPublicTitle(updatedTitle),
    });
  } catch (error) {
    console.error("DELETE /api/titles/[slug]/reviews error:", error);
    return NextResponse.json(
      { error: "Failed to delete review." },
      { status: 500 }
    );
  }
}
