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

async function main() {
  const arg = String(process.argv[2] || "").toUpperCase();
  if (
    arg !== "HOLLYWOOD" &&
    arg !== "BOLLYWOOD" &&
    arg !== "OTHERS" &&
    arg !== "REFRESH" &&
    arg !== "UPCOMING"
  ) {
    console.error(
      "Usage: npx tsx scripts/daily-sync.ts <HOLLYWOOD|BOLLYWOOD|OTHERS|REFRESH|UPCOMING>"
    );
    process.exit(1);
  }

  const [{ runIndustrySync, runCatalogRefresh, runUpcomingSync }, { prisma }] =
    await Promise.all([
      import("../src/lib/sync"),
      import("../src/lib/prisma"),
    ]);

  const startedAt = new Date().toISOString();
  console.log(`[${startedAt}] Starting daily ${arg} job...`);

  try {
    const result =
      arg === "REFRESH"
        ? await runCatalogRefresh("CRON")
        : arg === "UPCOMING"
          ? await runUpcomingSync("CRON")
          : await runIndustrySync(arg, "CRON");
    console.log(`[${new Date().toISOString()}] ${result.summary}`);
    if (result.importedTitles.length > 0) {
      console.log(
        "  Imported:",
        result.importedTitles
          .map((t) => `${t.title} (${t.type}, ${t.score})`)
          .join(" | ")
      );
    }
    if (result.status === "ERROR") {
      process.exitCode = 1;
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Daily sync fatal error:", err);
  process.exit(1);
});
