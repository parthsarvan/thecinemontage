import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  runCatalogRefresh,
  runIndustrySync,
  runUpcomingSync,
  type SyncIndustry,
  type SyncJobType,
} from "@/lib/sync";

export const dynamic = "force-dynamic";

const SCHEDULE = [
  {
    industry: "REFRESH" as SyncJobType,
    timeET: "02:00 AM GMT",
    label: "Score & Box Office Refresh",
    languages: "Active 90-day titles + 30 rotating catalog titles (IMDb, RT, Metacritic, Revenue & Status)",
  },
  {
    industry: "HOLLYWOOD" as SyncJobType,
    timeET: "07:00 AM GMT",
    label: "Hollywood (Movies & TV Series)",
    languages: "English",
  },
  {
    industry: "BOLLYWOOD" as SyncJobType,
    timeET: "09:00 AM GMT",
    label: "Bollywood (Movies & TV Series)",
    languages: "Hindi, Tamil, Telugu, Malayalam, Kannada",
  },
  {
    industry: "OTHERS" as SyncJobType,
    timeET: "11:00 AM GMT",
    label: "Others (Movies & TV Series)",
    languages: "Korean, Japanese",
  },
];

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const runs = await prisma.syncRun.findMany({
      orderBy: { createdAt: "desc" },
      take: 12,
    });

    return NextResponse.json({
      schedule: SCHEDULE,
      runs: runs.map((r) => ({
        id: r.id,
        industry: r.industry,
        trigger: r.trigger,
        status: r.status,
        importedCount: r.importedCount,
        refreshedCount: r.refreshedCount,
        rssMatchedCount: r.rssMatchedCount,
        skippedCount: r.skippedCount,
        summary: r.summary,
        errorMessage: r.errorMessage,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error("GET /api/admin/sync error:", error);
    return NextResponse.json(
      { error: "Failed to load sync history." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const body = await request.json();
    const raw = String(body.industry || "").toUpperCase();
    if (
      raw !== "HOLLYWOOD" &&
      raw !== "BOLLYWOOD" &&
      raw !== "OTHERS" &&
      raw !== "REFRESH" &&
      raw !== "UPCOMING"
    ) {
      return NextResponse.json(
        { error: "Job must be REFRESH, UPCOMING, HOLLYWOOD, BOLLYWOOD, or OTHERS." },
        { status: 400 }
      );
    }

    const result =
      raw === "REFRESH"
        ? await runCatalogRefresh("MANUAL")
        : raw === "UPCOMING"
          ? await runUpcomingSync("MANUAL")
          : await runIndustrySync(raw as SyncIndustry, "MANUAL");
    return NextResponse.json({ result });
  } catch (error) {
    console.error("POST /api/admin/sync error:", error);
    return NextResponse.json(
      { error: "Manual sync failed." },
      { status: 500 }
    );
  }
}
