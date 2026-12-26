import { prisma } from "./prisma";
import { snapToSteppedScale } from "./scoring";

/**
 * Atomically recalculates BOTH separated community scores on a Title:
 * - `criticScore` / `criticReviewCount` = Approved Critics ONLY (`user.isCritic = true`)
 * - `roomScore` / `roomReviewCount`     = Audience ONLY (`user.isCritic = false`, Standard + Verified)
 *
 * This guarantees Standard & Verified audience scores never destabilize the Approved Critics average!
 */
export async function recalculateTitleScores(titleId: string) {
  const allReviews = await prisma.roomReview.findMany({
    where: { titleId },
    select: {
      score: true,
      user: { select: { isCritic: true } },
    },
  });

  const criticReviews = allReviews.filter((r) => r.user.isCritic);
  const audienceReviews = allReviews.filter((r) => !r.user.isCritic);

  const criticReviewCount = criticReviews.length;
  const criticScore =
    criticReviewCount === 0
      ? null
      : snapToSteppedScale(
          criticReviews.reduce((acc, r) => acc + r.score, 0) / criticReviewCount
        );

  const roomReviewCount = audienceReviews.length;
  const roomScore =
    roomReviewCount === 0
      ? null
      : snapToSteppedScale(
          audienceReviews.reduce((acc, r) => acc + r.score, 0) / roomReviewCount
        );

  return prisma.title.update({
    where: { id: titleId },
    data: {
      criticScore,
      criticReviewCount,
      roomScore,
      roomReviewCount,
    },
  });
}

/**
 * Recalculates every Title a user has reviewed (called when Admin approves or revokes Critic status).
 */
export async function recalculateTitleScoresForUser(userId: string) {
  const rows = await prisma.roomReview.findMany({
    where: { userId },
    select: { titleId: true },
  });
  const uniqueTitleIds = Array.from(new Set(rows.map((r) => r.titleId)));
  for (const titleId of uniqueTitleIds) {
    await recalculateTitleScores(titleId);
  }
  return uniqueTitleIds.length;
}
