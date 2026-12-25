import fs from "fs";
import path from "path";

// Load .env from project root without requiring external dotenv dependency
function loadEnvFile() {
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvFile();

// 5 user-approved simple-English pilot reviews (applied first if missing, 0 API calls)
const APPROVED_PILOT_REVIEWS: Array<{
  title: string;
  type: "MOVIE" | "TV_SERIES";
  review: string;
}> = [
  {
    title: "Spider-Man: Brand New Day",
    type: "MOVIE",
    review: `A Gritty, Emotional Reset That Brings Peter Parker Back Down to Earth

Trading big multiverse chaos for a grounded, street-level story, Spider-Man: Brand New Day gives Tom Holland his most emotional movie yet. Critics praised how well it handles Peter Parker starting over completely alone after everyone forgets who he is, while tough crossover allies add real punch to the fight scenes.

Audiences showed up in huge numbers and loved the heart, humor, and big theater action, though a few reviewers felt the movie spends a bit too much time setting up future Marvel events at the expense of its own villains. Overall, the action and big-screen energy make this a must-see in theaters.

The CineMontage Verdict
• What Works: Tom Holland’s most mature performance, real emotional heart, and exciting street-level action.
• What Doesn’t: A few scenes feel more focused on teasing future Marvel movies than the current villain.
• Final Call: 4 / 5 — Go All Out — IMAX, Dolby, 3D or 4DX Only`,
  },
  {
    title: "Dune: Part Three",
    type: "MOVIE",
    review: `A Bold, Visually Stunning Finale Built for the Biggest Screen

Denis Villeneuve wraps up his sci-fi trilogy with a darker, more emotional story instead of playing it safe. Timothée Chalamet gives his best performance of all three movies as a ruler dealing with the heavy cost of his power, backed by great work from Zendaya, Anya Taylor-Joy, and Robert Pattinson. On the technical side, the visuals and Hans Zimmer’s booming music look and sound incredible.

Because the story jumps years ahead and packs in plenty of political twists, some viewers felt a few subplots moved a bit too fast compared to Part Two. Even so, audiences loved how big, fearless, and unforgettable it feels. If you enjoyed the first two parts, this easily earns an IMAX or Dolby ticket.

The CineMontage Verdict
• What Works: Timothée Chalamet’s best performance yet, jaw-dropping visuals, powerful music, and a bold ending.
• What Doesn’t: A fast-moving story with lots of political twists that leaves a few moments feeling slightly rushed.
• Final Call: 4 / 5 — Go All Out — IMAX, Dolby, 3D or 4DX Only`,
  },
  {
    title: "Harry Potter",
    type: "TV_SERIES",
    review: `A Magical, Book-Faithful Reboot Led by a Fantastic Young Cast

HBO’s new Harry Potter series shows why the wizarding world works so well as a TV show. With multiple episodes to tell Philosopher’s Stone, the show finally has room to include favorite book moments and side characters the original movie had to skip, all backed by movie-level sets and effects. Almost everyone agrees newcomer Dominic McLaughlin is terrific as a funnier, sharper Harry, with great chemistry alongside Arabella Stanton and Alastair Stout.

A few reviewers felt the first couple of episodes start a little slowly, and comparing the adult cast to the original movies is unavoidable. Still, fans—especially families watching together—are loving how rich and magical it feels.

The CineMontage Verdict
• What Works: Dominic McLaughlin’s charming breakout performance, rich book details, and movie-quality visuals.
• What Doesn’t: A slightly slow opening pace before Hogwarts really kicks into gear.
• Final Call: 4.5 / 5 — Drop Everything — Binge in 4K on Your Biggest TV`,
  },
  {
    title: "Ikkis",
    type: "MOVIE",
    review: `A Moving, Deeply Human War Drama and a Beautiful Farewell to Dharmendra

Instead of loud speeches and nonstop explosions, director Sriram Raghavan tells the true story of 21-year-old war hero Second Lieutenant Arun Khetarpal with quiet power and real heart. Moving between the 1971 war and a touching cross-border visit years later, the film won huge praise for focusing on courage, family grief, and humanity over noise.

Agastya Nanda turns in a sincere, heartfelt breakout performance, while legends Dharmendra and Jaideep Ahlawat steal the movie with deeply emotional scenes that give Dharmendra a truly unforgettable final bow. Viewers expecting a fast-paced masala action movie may find the tone quieter than usual, but its emotional impact stays with you long after it ends.

The CineMontage Verdict
• What Works: Honest, deeply moving storytelling, unforgettable acting from Dharmendra and Jaideep Ahlawat, and real heart.
• What Doesn’t: Slower, quiet pacing may feel different if you are expecting nonstop commercial action.
• Final Call: 5 / 5 — Go All Out — IMAX, Dolby, 3D or 4DX Only`,
  },
  {
    title: "Dada",
    type: "MOVIE",
    review: `Balakrishna’s Star Power and Slick Looks Can’t Save a Predictable Story

Set in the 1980s and 90s underworld, Dada brings back Nandamuri Balakrishna with stylish visuals and plenty of loud hero moments made for his hardcore fans. He brings his usual energy on screen, and a couple of big action scenes in the first half keep the theater crowd cheering.

The problem is the story feels way too familiar. Both critics and everyday moviegoers felt the second half slows down badly with a long, over-dramatic family flashback, while the loud background music gets tiring across a nearly three-hour runtime. Unless you are a die-hard Balakrishna fan, you can safely skip the theater and catch it later on streaming.

The CineMontage Verdict
• What Works: Balakrishna’s energetic screen presence, stylish visuals, and a few fun mass action scenes.
• What Doesn’t: A very predictable story, overly loud music, and a slow, dragging second half.
• Final Call: 2 / 5 — Skip the Ticket — Save It for Couch Night`,
  },
];

function parseArgInt(flag: string, fallback: number): number {
  const match = process.argv.find((a) => a.startsWith(`${flag}=`));
  if (!match) return fallback;
  const n = Number(match.slice(flag.length + 1));
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

function parseArgList(flag: string): string[] {
  const match = process.argv.find((a) => a.startsWith(`${flag}=`));
  if (!match) return [];
  return match
    .slice(flag.length + 1)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const limit = parseArgInt("--limit", 50);
  const delayMs = parseArgInt("--delay", 4500);
  const dryRun = process.argv.includes("--dry-run");
  const skipPilots = process.argv.includes("--no-pilots");
  const targetSlugs = parseArgList("--slugs");
  const isTargetedRefresh = targetSlugs.length > 0;

  const [
    { prisma },
    {
      generateCineMontageReview,
      GeminiRateLimitError,
      getConfiguredGeminiModel,
      isGeminiConfigured,
    },
  ] = await Promise.all([
    import("../src/lib/prisma"),
    import("../src/lib/aiReview"),
  ]);

  if (!dryRun && !isGeminiConfigured()) {
    console.error("ERROR: GEMINI_API_KEY is not set in .env or environment.");
    process.exit(1);
  }

  const model = getConfiguredGeminiModel();
  console.log(
    `[backfill-reviews] Starting (limit=${limit}, delay=${delayMs}ms, model=${model}, dryRun=${dryRun})`
  );

  let updatedCount = 0;
  let pilotCount = 0;
  let geminiCallCount = 0;
  let failedCount = 0;
  let hitRateLimit = false;

  try {
    // Phase 1: Apply any of the 5 user-approved pilot reviews that are still missing
    if (!isTargetedRefresh && !skipPilots && updatedCount < limit) {
      for (const pilot of APPROVED_PILOT_REVIEWS) {
        if (updatedCount >= limit) break;
        const match = await prisma.title.findFirst({
          where: {
            title: { equals: pilot.title, mode: "insensitive" },
            type: pilot.type,
            isUpcoming: false,
            OR: [{ foundersCutReview: null }, { foundersCutReview: "" }],
          },
          orderBy: { releaseDate: { sort: "desc", nulls: "last" } },
          select: { id: true, title: true, releaseDate: true, releaseYear: true },
        });

        if (!match) continue;

        const dateLabel = match.releaseDate
          ? match.releaseDate.toISOString().slice(0, 10)
          : String(match.releaseYear);

        if (dryRun) {
          console.log(
            `[DRY-RUN PILOT ${updatedCount + 1}/${limit}] Would apply approved pilot review -> "${match.title}" (${dateLabel})`
          );
          updatedCount += 1;
          pilotCount += 1;
          continue;
        }

        await prisma.title.update({
          where: { id: match.id },
          data: { foundersCutReview: pilot.review },
        });
        updatedCount += 1;
        pilotCount += 1;
        const words = pilot.review.trim().split(/\s+/).length;
        console.log(
          `[${updatedCount}/${limit}] Saved approved pilot review -> "${match.title}" (${dateLabel}, ${words} words)`
        );
      }
    }

    // Phase 2: Query remaining missing titles (or explicitly requested --slugs) sorted newest -> oldest
    const remainingBudget = isTargetedRefresh
      ? targetSlugs.length
      : Math.max(0, limit - updatedCount);
    if (remainingBudget > 0) {
      const candidates = await prisma.title.findMany({
        where: isTargetedRefresh
          ? {
              slug: { in: targetSlugs },
              isUpcoming: false,
              OR: [
                { isPersonalReview: false },
                { foundersCutReview: null },
                { foundersCutReview: "" },
              ],
            }
          : {
              isUpcoming: false,
              OR: [{ foundersCutReview: null }, { foundersCutReview: "" }],
            },
        orderBy: [
          { releaseDate: { sort: "desc", nulls: "last" } },
          { releaseYear: "desc" },
          { createdAt: "desc" },
        ],
        take: remainingBudget,
      });

      console.log(
        `[backfill-reviews] Found ${candidates.length} newest title(s) queued for Gemini generation.`
      );

      for (let i = 0; i < candidates.length; i++) {
        const item = candidates[i];
        const dateLabel = item.releaseDate
          ? item.releaseDate.toISOString().slice(0, 10)
          : String(item.releaseYear);

        if (dryRun) {
          console.log(
            `[DRY-RUN ${updatedCount + 1}/${limit}] Would generate -> "${item.title}" (${item.type}, ${dateLabel}, score=${item.foundersCutScore})`
          );
          updatedCount += 1;
          continue;
        }

        const providerNames = Array.isArray(item.watchProviders)
          ? (item.watchProviders as Array<{ name?: string }>)
              .map((p) => p.name ?? "")
              .filter(Boolean)
          : [];

        try {
          geminiCallCount += 1;
          const result = await generateCineMontageReview({
            title: item.title,
            type: item.type === "TV_SERIES" ? "TV_SERIES" : "MOVIE",
            releaseYear: item.releaseYear,
            language: item.language,
            runtime: item.runtime,
            genres: item.genres,
            castMembers: item.castMembers,
            intro: item.intro,
            foundersCutScore: item.foundersCutScore,
            tmdbId: item.tmdbId,
            watchProviderNames: providerNames,
          });

          // Safety re-check: never overwrite any existing written review in normal backfill,
          // and in targeted refresh never overwrite a personal written review.
          const res = await prisma.title.updateMany({
            where: isTargetedRefresh
              ? {
                  id: item.id,
                  OR: [
                    { isPersonalReview: false },
                    { foundersCutReview: null },
                    { foundersCutReview: "" },
                  ],
                }
              : {
                  id: item.id,
                  OR: [{ foundersCutReview: null }, { foundersCutReview: "" }],
                },
            data: { foundersCutReview: result.review },
          });

          if (res.count > 0) {
            updatedCount += 1;
            const words = result.review.trim().split(/\s+/).length;
            console.log(
              `[${updatedCount}/${limit}] Generated -> "${item.title}" (${dateLabel}, score=${item.foundersCutScore}, ${words} words, ${result.tmdbReviewCount} TMDB reviews)`
            );
          } else {
            console.log(
              `[SKIP] "${item.title}" already updated or marked personal.`
            );
          }
        } catch (err) {
          if (err instanceof GeminiRateLimitError) {
            hitRateLimit = true;
            console.warn(
              `[RATE LIMIT] Hit Gemini 429 on "${item.title}": ${err.message}. Stopping cleanly to preserve quota.`
            );
            break;
          }
          failedCount += 1;
          console.error(
            `[ERROR] Failed on "${item.title}":`,
            err instanceof Error ? err.message : err
          );
        }

        if (i < candidates.length - 1 && delayMs > 0) {
          await sleep(delayMs);
        }
      }
    }

    const totalMissingAfter = await prisma.title.count({
      where: {
        isUpcoming: false,
        OR: [{ foundersCutReview: null }, { foundersCutReview: "" }],
      },
    });

    console.log("\n=== Backfill Summary ===");
    console.log(`Updated this run: ${updatedCount} (${pilotCount} pilot + ${updatedCount - pilotCount} Gemini)`);
    console.log(`Gemini API calls: ${geminiCallCount}`);
    console.log(`Failed: ${failedCount}${hitRateLimit ? " (stopped early due to 429 rate limit)" : ""}`);
    console.log(`Remaining scored titles without written review: ${totalMissingAfter}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Backfill fatal error:", err);
  process.exit(1);
});
