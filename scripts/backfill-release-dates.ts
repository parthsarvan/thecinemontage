import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function fetchTmdbReleaseDate(
  tmdbId: number,
  type: string
): Promise<string | null> {
  const token = process.env.TMDB_READ_ACCESS_TOKEN?.trim();
  const apiKey = process.env.TMDB_API_KEY?.trim();
  const endpoint = type === "TV_SERIES" ? `/tv/${tmdbId}` : `/movie/${tmdbId}`;
  const url = new URL(`https://api.themoviedb.org/3${endpoint}`);
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  } else if (apiKey) {
    url.searchParams.set("api_key", apiKey);
  }
  const res = await fetch(url.toString(), { headers });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    release_date?: string;
    first_air_date?: string;
  };
  const raw = type === "TV_SERIES" ? data.first_air_date : data.release_date;
  return raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
}

async function main() {
  const targets = await prisma.title.findMany({
    where: { tmdbId: { not: null }, releaseDate: null },
    select: { id: true, title: true, tmdbId: true, type: true },
  });

  console.log(`Backfilling releaseDate for ${targets.length} titles (TMDB only — 0 OMDb calls)...`);
  let updated = 0;

  for (const item of targets) {
    if (!item.tmdbId) continue;
    const rawDate = await fetchTmdbReleaseDate(item.tmdbId, item.type);
    if (!rawDate) continue;
    await prisma.title.update({
      where: { id: item.id },
      data: {
        releaseDate: new Date(`${rawDate}T00:00:00Z`),
        releaseYear: Number(rawDate.slice(0, 4)),
      },
    });
    updated += 1;
  }

  console.log(`Updated releaseDate on ${updated}/${targets.length} titles.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
