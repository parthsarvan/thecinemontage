import fs from "fs";
import path from "path";
import type { MediaType } from "../src/lib/scoring";

function loadEnvFile() {
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;
  for (const rawLine of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvFile();

async function main() {
  const regenTierMismatches = process.argv.includes("--regenerate-tier-mismatches");
  const todayIso = new Date().toISOString().slice(0, 10);

  const [
    { prisma },
    { formatScore, getVerdict },
    { isSeasonUpcoming, parseStoredSeasons },
    {
      generateCineMontageReview,
      isGeminiConfigured,
      syncVerdictLineInReview,
    },
  ] = await Promise.all([
    import("../src/lib/prisma"),
    import("../src/lib/scoring"),
    import("../src/lib/seasons"),
    import("../src/lib/aiReview"),
  ]);

  const allTitles = await prisma.title.findMany({
    orderBy: [{ releaseDate: "desc" }, { createdAt: "desc" }],
  });

  console.log(`Auditing ${allTitles.length} titles (today=${todayIso}, regenTierMismatches=${regenTierMismatches})...`);

  let upcomingTitlesCleaned = 0;
  let futureLiveFlagged = 0;
  let unreleasedSeasonsCleaned = 0;
  let mainTaglinesFixed = 0;
  let mainTierRegenerated = 0;
  let seasonTaglinesFixed = 0;

  for (const t of allTitles) {
    const mediaType = t.type as MediaType;
    const releaseIso = t.releaseDate ? t.releaseDate.toISOString().slice(0, 10) : null;
    const updates: Record<string, unknown> = {};

    // 1. Check upcoming titles: must never have a review
    if (t.isUpcoming && (t.foundersCutReview || t.foundersCutScore > 0)) {
      updates.foundersCutReview = null;
      updates.foundersCutScore = 0;
      upcomingTitlesCleaned += 1;
      console.log(`  [Upcoming Title Cleaned] ${t.title} (${t.slug})`);
    }

    // 2. Check if any live title has a strictly future release date (beyond today + 1 day)
    if (!t.isUpcoming && releaseIso && releaseIso > todayIso) {
      futureLiveFlagged += 1;
      console.log(
        `  [Future Release Check] ${t.title} (${t.slug}) | type=${t.type} | releaseDate=${releaseIso} | hasReview=${Boolean(t.foundersCutReview)}`
      );
    }

    // 3. Audit main written review Final Call & Verdict Tier alignment
    if (!t.isUpcoming && t.foundersCutReview?.trim() && t.foundersCutScore > 0) {
      const expectedVerdict = getVerdict(t.foundersCutScore, mediaType);
      const expectedScoreStr = formatScore(t.foundersCutScore);
      const expectedLine = `• Final Call: ${expectedScoreStr} / 5 — ${expectedVerdict.message}`;

      const match = t.foundersCutReview.match(/^•\s*Final Call:\s*(.*)$/im);
      const currentLine = match ? match[0].trim() : null;

      if (!currentLine || currentLine !== expectedLine) {
        // Detect if the tier itself changed (e.g., 4/5 review now at 3.5/5!)
        const oldScoreMatch = match?.[1]?.match(/^(\d+(?:\.\d+)?)\s*\/\s*5/);
        const oldScore = oldScoreMatch ? Number(oldScoreMatch[1]) : null;
        const tierChanged =
          oldScore !== null &&
          !Number.isNaN(oldScore) &&
          getVerdict(oldScore, mediaType).tier !== expectedVerdict.tier;

        if (
          tierChanged &&
          regenTierMismatches &&
          !t.isPersonalReview &&
          isGeminiConfigured()
        ) {
          try {
            const providers = Array.isArray(t.watchProviders)
              ? (t.watchProviders as Array<{ name?: string }>)
                  .map((p) => p.name ?? "")
                  .filter(Boolean)
              : [];
            const res = await generateCineMontageReview({
              title: t.title,
              type: mediaType,
              releaseYear: t.releaseYear,
              language: t.language,
              runtime: t.runtime,
              genres: t.genres,
              castMembers: t.castMembers,
              intro: t.intro,
              foundersCutScore: t.foundersCutScore,
              tmdbId: t.tmdbId,
              watchProviderNames: providers,
            });
            updates.foundersCutReview = res.review;
            mainTierRegenerated += 1;
            console.log(
              `  [Tier Regenerated] ${t.title} (${t.slug}): ${oldScore}/5 -> ${expectedScoreStr}/5 (${expectedVerdict.message})`
            );
          } catch (err) {
            updates.foundersCutReview = syncVerdictLineInReview(
              t.foundersCutReview,
              t.foundersCutScore,
              mediaType
            );
            mainTaglinesFixed += 1;
            console.warn(
              `  [Tagline Synced (regen failed)] ${t.title}: ${err instanceof Error ? err.message : err}`
            );
          }
        } else if (!t.isPersonalReview) {
          updates.foundersCutReview = syncVerdictLineInReview(
            t.foundersCutReview,
            t.foundersCutScore,
            mediaType
          );
          mainTaglinesFixed += 1;
          console.log(
            `  [Main Tagline Synced] ${t.title} (${t.slug}): -> ${expectedScoreStr}/5 (${expectedVerdict.message})`
          );
        }
      }
    }

    // 4. Audit EVERY season of EVERY TV Series (unreleased check + Final Call tagline alignment)
    if (t.type === "TV_SERIES") {
      const seasons = parseStoredSeasons(t.seasons);
      if (seasons.length > 0) {
        let seasonsDirty = false;
        const repairedSeasons = seasons.map((s) => {
          // A. Unreleased / TBA season must NEVER have a non-personal review or score
          if (t.isUpcoming || isSeasonUpcoming(s.airDate)) {
            if (!s.isPersonalReview && (s.review || s.score)) {
              seasonsDirty = true;
              unreleasedSeasonsCleaned += 1;
              console.log(
                `  [Unreleased Season Cleaned] ${t.title} S${s.seasonNumber} (airDate=${s.airDate ?? "null"})`
              );
              return { ...s, score: null, review: null };
            }
            return s;
          }

          // B. Released season with a score & non-personal review -> ensure Final Call matches exact score & TV verdict
          if (s.score && s.score > 0 && s.review?.trim() && !s.isPersonalReview) {
            const expectedV = getVerdict(s.score, "TV_SERIES");
            const expectedLine = `• Final Call: ${formatScore(s.score)} / 5 — ${expectedV.message}`;
            const m = s.review.match(/^•\s*Final Call:.*$/im);
            if (!m || m[0].trim() !== expectedLine) {
              seasonsDirty = true;
              seasonTaglinesFixed += 1;
              const synced = m
                ? s.review.replace(/^•\s*Final Call:.*$/im, expectedLine)
                : `${s.review.trim()}\n${expectedLine}`;
              console.log(
                `  [Season Tagline Synced] ${t.title} S${s.seasonNumber} -> ${formatScore(s.score)}/5 (${expectedV.message})`
              );
              return { ...s, review: synced };
            }
          }

          return s;
        });

        if (seasonsDirty) {
          updates.seasons = repairedSeasons as unknown as object;
        }
      }
    }

    if (Object.keys(updates).length > 0) {
      await prisma.title.update({
        where: { id: t.id },
        data: updates,
      });
    }
  }

  console.log("\n=== AUDIT SUMMARY ===");
  console.log(`  Upcoming titles cleaned:     ${upcomingTitlesCleaned}`);
  console.log(`  Future-date live flagged:    ${futureLiveFlagged}`);
  console.log(`  Unreleased seasons cleaned:  ${unreleasedSeasonsCleaned}`);
  console.log(`  Main reviews regenerated:    ${mainTierRegenerated}`);
  console.log(`  Main taglines synced:        ${mainTaglinesFixed}`);
  console.log(`  Season taglines synced:      ${seasonTaglinesFixed}`);

  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
