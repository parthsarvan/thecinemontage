import fs from "fs";
import path from "path";
import { Prisma } from "@prisma/client";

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

async function main() {
  const [
    { prisma },
    { fetchTmdbTrailerKey, fetchTmdbWatchProviders, searchTmdb },
  ] = await Promise.all([
    import("../src/lib/prisma"),
    import("../src/lib/tmdb"),
  ]);

  const forceAll = process.argv.includes("--all");

  const titles = await prisma.title.findMany({
    where: forceAll
      ? undefined
      : {
          OR: [
            { trailerKey: null },
            { watchProviders: { equals: Prisma.DbNull } },
          ],
        },
    select: {
      id: true,
      title: true,
      type: true,
      tmdbId: true,
      releaseYear: true,
      releaseDate: true,
      status: true,
      trailerKey: true,
      watchProviders: true,
    },
    orderBy: { createdAt: "desc" },
  });

  console.log(
    `Found ${titles.length} titles needing trailer and/or Where to Watch backfill...`
  );

  let trailersAdded = 0;
  let providersAdded = 0;
  let failed = 0;
  const CONCURRENCY = 8;

  for (let i = 0; i < titles.length; i += CONCURRENCY) {
    const chunk = titles.slice(i, i + CONCURRENCY);
    await Promise.all(
      chunk.map(async (item) => {
        try {
          let tmdbId = item.tmdbId;
          const mediaType = item.type as "MOVIE" | "TV_SERIES";

          if (!tmdbId) {
            const hits = await searchTmdb(item.title, mediaType);
            const match =
              hits.find((h) => h.releaseYear === item.releaseYear) ?? hits[0];
            tmdbId = match?.tmdbId ?? null;
          }

          if (!tmdbId) {
            failed += 1;
            return;
          }

          const releaseDateStr = item.releaseDate
            ? item.releaseDate.toISOString().slice(0, 10)
            : null;

          const needsTrailer = !item.trailerKey;
          const needsProviders =
            forceAll ||
            item.watchProviders === null ||
            item.watchProviders === undefined;

          const [trailerKey, providers] = await Promise.all([
            needsTrailer
              ? fetchTmdbTrailerKey(tmdbId, mediaType)
              : Promise.resolve(null),
            needsProviders
              ? fetchTmdbWatchProviders({
                  tmdbId,
                  type: mediaType,
                  status: item.status,
                  releaseDate: releaseDateStr,
                })
              : Promise.resolve(null),
          ]);

          const data: Prisma.TitleUpdateInput = {};
          if (!item.tmdbId && tmdbId) {
            data.tmdbId = tmdbId;
          }
          if (needsTrailer && trailerKey) {
            data.trailerKey = trailerKey;
            trailersAdded += 1;
          }
          if (needsProviders && providers) {
            data.watchProviders = providers as unknown as Prisma.InputJsonValue;
            if (providers.length > 0) {
              providersAdded += 1;
            }
          }

          if (Object.keys(data).length > 0) {
            await prisma.title.update({
              where: { id: item.id },
              data,
            });
          }
        } catch {
          failed += 1;
        }
      })
    );

    if ((i + CONCURRENCY) % 80 === 0 || i + CONCURRENCY >= titles.length) {
      console.log(
        `  Progress: ${Math.min(i + CONCURRENCY, titles.length)}/${titles.length} (trailers: +${trailersAdded}, providers: +${providersAdded}, missed: ${failed})`
      );
    }
  }

  console.log(
    `Done! Backfilled ${trailersAdded} trailers and ${providersAdded} Where to Watch entries across ${titles.length} titles.`
  );
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error("Media backfill failed:", err);
  process.exit(1);
});
