import "dotenv/config";
import { syncNewsFeeds } from "../src/lib/news";
import { prisma } from "../src/lib/prisma";

async function main() {
  console.log("[sync-news] Starting RSS news sync...");
  const summary = await syncNewsFeeds();
  console.log(
    `[sync-news] Done in ${summary.durationMs}ms | feeds: ${summary.feedsSucceeded}/${summary.feedsAttempted} | upserted: ${summary.upsertedCount} | catalog-matched: ${summary.matchedCatalogCount} | pruned: ${summary.prunedCount}`
  );
  console.log(
    `[sync-news] Approved partner domains gated from DB: ${summary.approvedPartnerHosts.join(", ") || "(none)"}`
  );
  if (summary.feedsFailed.length > 0) {
    console.warn(`[sync-news] Failed/empty feeds: ${summary.feedsFailed.join(", ")}`);
  }
}

main()
  .catch((err) => {
    console.error("[sync-news] Fatal error:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
