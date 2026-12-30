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
  const [{ syncNowPlayingTheaters }, { prisma }] = await Promise.all([
    import("../src/lib/sync"),
    import("../src/lib/prisma"),
  ]);

  try {
    const res = await syncNowPlayingTheaters();
    console.log(
      `[sync-now-playing] TMDB active IDs: ${res.tmdbActiveCount} | Matched & marked inTheaters: ${res.markedInTheaters} | Cleared exited movies: ${res.clearedOld}`
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("sync-now-playing failed:", err);
  process.exit(1);
});
