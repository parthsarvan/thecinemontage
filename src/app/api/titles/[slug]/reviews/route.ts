import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { isValidSteppedScore } from "@/lib/scoring";
import { toPublicTitle, toRoomReviewDTO } from "@/lib/serializers";
import { checkRateLimit } from "@/lib/rate-limit";
import { recalculateTitleScores } from "@/lib/recalculateScores";
import { isSeasonUpcoming, parseStoredSeasons } from "@/lib/seasons";
import { validateSafeExternalUrl } from "@/lib/criticImporter";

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
    const [title, dbUser] = await Promise.all([
      prisma.title.findUnique({ where: { slug } }),
      prisma.user.findUnique({
        where: { id: user.userId },
        select: { isCritic: true },
      }),
    ]);
    if (!title) {
      return NextResponse.json({ error: "Title not found." }, { status: 404 });
    }

    const isApprovedCritic = Boolean(dbUser?.isCritic);

    // Approved Critics attend press screenings & festivals ahead of public release,
    // so they can post early reviews on upcoming titles while The Room stays locked until release day.
    if (title.isUpcoming && !isApprovedCritic) {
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

    // Resolve seasonNumber:
    // - Movies & single-season TV shows always store seasonNumber = 0
    // - Multi-season TV series accept 0 (Overall Series) or any aired season number
    // - Approved Critics can ALSO review upcoming/press-screened seasons early!
    let seasonNumber = 0;
    if (title.type === "TV_SERIES") {
      const allSeasons = parseStoredSeasons(title.seasons);
      const eligibleSeasons = isApprovedCritic
        ? allSeasons
        : allSeasons.filter((s) => !isSeasonUpcoming(s.airDate));
      if (
        eligibleSeasons.length > 1 &&
        body.seasonNumber !== undefined &&
        body.seasonNumber !== null
      ) {
        const parsedSeason = Math.floor(Number(body.seasonNumber));
        if (!Number.isFinite(parsedSeason) || parsedSeason < 0) {
          return NextResponse.json(
            { error: "Please select a valid season to review." },
            { status: 400 }
          );
        }
        if (parsedSeason > 0) {
          const validSeason = eligibleSeasons.some(
            (s) => s.seasonNumber === parsedSeason
          );
          if (!validSeason) {
            return NextResponse.json(
              { error: "You can only review seasons that have already premiered." },
              { status: 400 }
            );
          }
        }
        seasonNumber = parsedSeason;
      }
    }

    const commentRaw = typeof body.comment === "string" ? body.comment.trim() : "";
    const comment =
      commentRaw.length > 0
        ? commentRaw.length <= 10000
          ? commentRaw
          : (() => {
              const slice = commentRaw.slice(0, 10000);
              const sentenceEnd = Math.max(
                slice.lastIndexOf(". "),
                slice.lastIndexOf("! "),
                slice.lastIndexOf("? "),
                slice.lastIndexOf(".\n")
              );
              if (sentenceEnd >= 9400) return slice.slice(0, sentenceEnd + 1).trimEnd();
              const lastSpace = slice.lastIndexOf(" ");
              return `${(lastSpace > 9800 ? slice.slice(0, lastSpace) : slice).trimEnd()}…`;
            })()
        : null;

    // Optional external full-review URL for Approved Critics (e.g. freelance IGN / YouTube / blog article)
    let externalReviewUrlUpdate: { externalReviewUrl?: string | null } = {};
    if (isApprovedCritic && body.externalReviewUrl !== undefined) {
      const rawUrl =
        typeof body.externalReviewUrl === "string"
          ? body.externalReviewUrl.trim()
          : "";
      if (!rawUrl) {
        externalReviewUrlUpdate = { externalReviewUrl: null };
      } else {
        try {
          externalReviewUrlUpdate = {
            externalReviewUrl: validateSafeExternalUrl(rawUrl)
              .toString()
              .slice(0, 500),
          };
        } catch {
          return NextResponse.json(
            { error: "Please enter a valid https:// URL for your full review link." },
            { status: 400 }
          );
        }
      }
    }

    const review = await prisma.roomReview.upsert({
      where: {
        titleId_userId_seasonNumber: {
          titleId: title.id,
          userId: user.userId,
          seasonNumber,
        },
      },
      update: {
        score: numericScore,
        comment,
        ...externalReviewUrlUpdate,
      },
      create: {
        titleId: title.id,
        userId: user.userId,
        seasonNumber,
        score: numericScore,
        comment,
        ...externalReviewUrlUpdate,
      },
      include: {
        user: {
          select: {
            name: true,
            avatarUrl: true,
            emailVerified: true,
            isCritic: true,
            criticPublication: true,
          },
        },
      },
    });

    const updatedTitle = await recalculateTitleScores(title.id);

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
    const [title, dbUser] = await Promise.all([
      prisma.title.findUnique({ where: { slug } }),
      prisma.user.findUnique({
        where: { id: user.userId },
        select: { isCritic: true },
      }),
    ]);
    if (!title) {
      return NextResponse.json({ error: "Title not found." }, { status: 404 });
    }
    if (title.isUpcoming && !dbUser?.isCritic && user.role !== "ADMIN") {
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
    const seasonParam = searchParams.get("seasonNumber");

    if (reviewId) {
      if (user.role === "ADMIN") {
        await prisma.roomReview.deleteMany({
          where: { id: reviewId, titleId: title.id },
        });
      } else {
        await prisma.roomReview.deleteMany({
          where: { id: reviewId, titleId: title.id, userId: user.userId },
        });
      }
    } else if (seasonParam !== null && seasonParam !== "") {
      const parsedSeason = Math.floor(Number(seasonParam));
      if (Number.isFinite(parsedSeason) && parsedSeason >= 0) {
        await prisma.roomReview.deleteMany({
          where: {
            titleId: title.id,
            userId: user.userId,
            seasonNumber: parsedSeason,
          },
        });
      }
    } else {
      await prisma.roomReview.deleteMany({
        where: { titleId: title.id, userId: user.userId },
      });
    }

    const updatedTitle = await recalculateTitleScores(title.id);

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
