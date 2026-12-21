import { PrismaClient } from "@prisma/client";
import { getTmdbFullDetails } from "../src/lib/tmdb";
import type { MediaType } from "../src/lib/scoring";

const prisma = new PrismaClient();

async function main() {
  // 1. Remove only the starter SVG placeholder titles
  const deleted = await prisma.title.deleteMany({
    where: {
      posterUrl: { startsWith: "/posters/" },
    },
  });
  console.log(`Removed ${deleted.count} starter SVG placeholder titles.`);

  // 2. Backfill cast photos, status, budget, and revenue on all existing TMDB titles
  const tmdbTitles = await prisma.title.findMany({
    where: { tmdbId: { not: null } },
    select: { id: true, title: true, tmdbId: true, type: true },
  });

  console.log(`Backfilling ${tmdbTitles.length} existing TMDB titles...`);
  let updatedCount = 0;

  for (const item of tmdbTitles) {
    if (!item.tmdbId) continue;
    try {
      const details = await getTmdbFullDetails(
        item.tmdbId,
        item.type as MediaType
      );
      await prisma.title.update({
        where: { id: item.id },
        data: {
          status: details.status,
          language: details.language,
          budget:
            details.budget !== null ? BigInt(Math.round(details.budget)) : null,
          revenue:
            details.revenue !== null
              ? BigInt(Math.round(details.revenue))
              : null,
          castMembers: details.castMembers,
          castDetails: details.castDetails as unknown as object,
        },
      });
      updatedCount += 1;
    } catch (err) {
      console.error(`Failed to backfill ${item.title}:`, err);
    }
  }

  console.log(`Backfilled ${updatedCount}/${tmdbTitles.length} TMDB titles successfully.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
