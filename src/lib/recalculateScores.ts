import { prisma } from "./prisma";
import { snapToSteppedScale } from "./scoring";
import { parseStoredSeasons } from "./seasons";
import { invalidateFeedCache } from "./feedCache";

function computePerUserWeightedAverage(
  rows: Array<{ userId: string; score: number }>
): number | null {
  if (rows.length === 0) return null;
  const byUser = new Map<string, number[]>();
  for (const r of rows) {
    const list = byUser.get(r.userId);
    if (list) list.push(r.score);
    else byUser.set(r.userId, [r.score]);
  }
  let sumUserAverages = 0;
  for (const scores of byUser.values()) {
    sumUserAverages += scores.reduce((a, b) => a + b, 0) / scores.length;
  }
  return snapToSteppedScale(sumUserAverages / byUser.size);
}

/**
 * Atomically recalculates BOTH separated community scores on a Title AND per-season scores
 * for multi-season TV Series:
 * - `criticScore` / `criticReviewCount` = Approved Critics ONLY (`user.isCritic = true`)
 * - `roomScore` / `roomReviewCount`     = Audience ONLY (`user.isCritic = false`, Standard + Verified)
 *
 * Overall series averages weight each user equally (1 weight per person, averaging their season
 * ratings first so 1 person reviewing 6 seasons never overpowers 5 members reviewing 1 season).
 * Individual season cards average all Critics / Room reviews posted for that specific season.
 */
export async function recalculateTitleScores(titleId: string) {
  const [title, allReviews] = await Promise.all([
    prisma.title.findUnique({
      where: { id: titleId },
      select: { id: true, type: true, seasons: true },
    }),
    prisma.roomReview.findMany({
      where: { titleId },
      select: {
        userId: true,
        seasonNumber: true,
        score: true,
        user: { select: { isCritic: true } },
      },
    }),
  ]);

  const criticReviews = allReviews.filter((r) => r.user.isCritic);
  const audienceReviews = allReviews.filter((r) => !r.user.isCritic);

  const criticReviewCount = criticReviews.length;
  const criticScore = computePerUserWeightedAverage(criticReviews);

  const roomReviewCount = audienceReviews.length;
  const roomScore = computePerUserWeightedAverage(audienceReviews);

  // Also recompute per-season Critics & Room averages on TV_SERIES titles
  let updatedSeasons: object | undefined = undefined;
  if (title && title.type === "TV_SERIES") {
    const storedSeasons = parseStoredSeasons(title.seasons);
    if (storedSeasons.length > 0) {
      const nextSeasons = storedSeasons.map((season) => {
        const sCritics = criticReviews.filter(
          (r) => r.seasonNumber === season.seasonNumber
        );
        const sAudience = audienceReviews.filter(
          (r) => r.seasonNumber === season.seasonNumber
        );
        return {
          ...season,
          criticReviewCount: sCritics.length,
          criticScore:
            sCritics.length === 0
              ? null
              : snapToSteppedScale(
                  sCritics.reduce((acc, r) => acc + r.score, 0) / sCritics.length
                ),
          roomReviewCount: sAudience.length,
          roomScore:
            sAudience.length === 0
              ? null
              : snapToSteppedScale(
                  sAudience.reduce((acc, r) => acc + r.score, 0) / sAudience.length
                ),
        };
      });
      updatedSeasons = nextSeasons as unknown as object;
    }
  }

  const updated = await prisma.title.update({
    where: { id: titleId },
    data: {
      criticScore,
      criticReviewCount,
      roomScore,
      roomReviewCount,
      ...(updatedSeasons !== undefined ? { seasons: updatedSeasons } : {}),
    },
  });
  invalidateFeedCache();
  return updated;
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
