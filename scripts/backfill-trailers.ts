import fs from "fs";
import path from "path";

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
  const [{ prisma }, { fetchTmdbTrailerKey, searchTmdb }] = await Promise.all([
    import("../src/lib/prisma"),
    import("../src/lib/tmdb"),
  ]);

  const titles = await prisma.title.findMany({
    where: { trailerKey: null },
    select: {
      id: true,
      title: true,
      type: true,
      tmdbId: true,
      releaseYear: true,
    },
    orderBy: { createdAt: "desc" },
  });

  console.log(`Found ${titles.length} titles without a trailerKey. Backfilling from TMDB...`);

  let updated = 0;
  let notFound = 0;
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
            notFound += 1;
            return;
          }

          const key = await fetchTmdbTrailerKey(tmdbId, mediaType);
          if (key) {
            await prisma.title.update({
              where: { id: item.id },
              data: {
                trailerKey: key,
                ...(item.tmdbId ? {} : { tmdbId }),
              },
            });
            updated += 1;
          } else {
            notFound += 1;
          }
        } catch {
          notFound += 1;
        }
      })
    );

    if ((i + CONCURRENCY) % 80 === 0 || i + CONCURRENCY >= titles.length) {
      console.log(
        `  Progress: ${Math.min(i + CONCURRENCY, titles.length)}/${titles.length} (added: ${updated}, unavailable: ${notFound})`
      );
    }
  }

  console.log(`Done! Added official trailers to ${updated}/${titles.length} titles.`);
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error("Trailer backfill failed:", err);
  process.exit(1);
});
