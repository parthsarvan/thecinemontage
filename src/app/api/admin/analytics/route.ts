import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function utcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function buildDaySeries(days: number): string[] {
  const out: string[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    out.push(utcDateKey(d));
  }
  return out;
}

export async function GET(request: Request) {
  try {
    const session = await getCurrentUser();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const rawDays = Number(searchParams.get("days") || "30");
    const days = rawDays === 7 ? 7 : rawDays === 90 ? 90 : 30;

    const now = new Date();
    const todayKey = utcDateKey(now);
    const daySeries = buildDaySeries(days);
    const startDayKey = daySeries[0];
    const startOfToday = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );
    const sevenDaysAgo = new Date(now.getTime() - 7 * 86_400_000);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 86_400_000);
    const periodStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1))
    );

    const [
      allUsers,
      titleStats,
      totalCriticReviews,
      totalRoomReviews,
      criticReviews7d,
      roomReviews7d,
      totalWatchlists,
      totalDiaryLogs,
      totalNotifyMe,
      totalFollows,
      iosDeviceTokens,
      pendingCriticApps,
      pendingCriticLinks,
      pendingCriticQueue,
      trafficRows,
    ] = await Promise.all([
      prisma.user.findMany({
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          emailVerified: true,
          isCritic: true,
          criticPublication: true,
          googleSub: true,
          appleSub: true,
          createdAt: true,
          _count: {
            select: {
              reviews: true,
              watchlist: true,
              diaryEntries: true,
            },
          },
        },
      }),
      prisma.title.groupBy({
        by: ["type", "isUpcoming", "hasFoundersCut"],
        _count: true,
      }),
      prisma.roomReview.count({ where: { user: { isCritic: true } } }),
      prisma.roomReview.count({ where: { user: { isCritic: false } } }),
      prisma.roomReview.count({
        where: { user: { isCritic: true }, createdAt: { gte: sevenDaysAgo } },
      }),
      prisma.roomReview.count({
        where: { user: { isCritic: false }, createdAt: { gte: sevenDaysAgo } },
      }),
      prisma.watchlistItem.count(),
      prisma.watchDiaryEntry.count(),
      prisma.upcomingInterest.count(),
      prisma.userFollow.count(),
      prisma.deviceToken.count(),
      prisma.criticApplication.count({ where: { status: "PENDING" } }),
      prisma.user.count({
        where: { isCritic: true, pendingCriticLinks: { not: null } },
      }),
      prisma.pendingCriticImport.count({ where: { status: "PENDING" } }),
      prisma.dailyTrafficStat.findMany({
        where: { day: { gte: startDayKey } },
        select: { day: true, kind: true, key: true, views: true },
      }),
    ]);

    // 1. User Account Breakdown
    let approvedCritics = 0;
    let verifiedMembers = 0;
    let unverifiedMembers = 0;
    let admins = 0;
    let googleUsers = 0;
    let appleUsers = 0;
    let emailPasswordUsers = 0;
    let newUsersToday = 0;
    let newUsers7d = 0;
    let newUsers30d = 0;

    const signupsByDay = new Map<string, number>();
    for (const d of daySeries) signupsByDay.set(d, 0);

    for (const u of allUsers) {
      if (u.role === "ADMIN") admins++;
      if (u.isCritic) {
        approvedCritics++;
      } else if (u.emailVerified) {
        verifiedMembers++;
      } else {
        unverifiedMembers++;
      }

      if (u.googleSub) googleUsers++;
      else if (u.appleSub) appleUsers++;
      else emailPasswordUsers++;

      if (u.createdAt >= startOfToday) newUsersToday++;
      if (u.createdAt >= sevenDaysAgo) newUsers7d++;
      if (u.createdAt >= thirtyDaysAgo) newUsers30d++;
      if (u.createdAt >= periodStart) {
        const key = utcDateKey(u.createdAt);
        if (signupsByDay.has(key)) {
          signupsByDay.set(key, (signupsByDay.get(key) ?? 0) + 1);
        }
      }
    }

    // 2. Catalog Summary
    let totalTitles = 0;
    let moviesCount = 0;
    let seriesCount = 0;
    let upcomingCount = 0;
    let foundersScoredCount = 0;
    let criticsOnlyCount = 0;
    for (const row of titleStats) {
      totalTitles += row._count;
      if (row.type === "MOVIE") moviesCount += row._count;
      else seriesCount += row._count;
      if (row.isUpcoming) {
        upcomingCount += row._count;
      } else if (row.hasFoundersCut) {
        foundersScoredCount += row._count;
      } else {
        criticsOnlyCount += row._count;
      }
    }

    // 3. Traffic Aggregation
    const viewsByDay = new Map<string, number>();
    for (const d of daySeries) viewsByDay.set(d, 0);

    const aggByKind: Record<string, Map<string, number>> = {
      PAGE: new Map(),
      COUNTRY: new Map(),
      REFERRER: new Map(),
      DEVICE: new Map(),
      TITLE: new Map(),
      CRITIC: new Map(),
    };

    let viewsToday = 0;
    let views7d = 0;
    let viewsPeriod = 0;
    const sevenDayCutoff = buildDaySeries(7)[0];

    for (const row of trafficRows) {
      if (row.kind === "TOTAL") {
        viewsPeriod += row.views;
        if (row.day === todayKey) viewsToday += row.views;
        if (row.day >= sevenDayCutoff) views7d += row.views;
        if (viewsByDay.has(row.day)) {
          viewsByDay.set(row.day, (viewsByDay.get(row.day) ?? 0) + row.views);
        }
      } else if (aggByKind[row.kind]) {
        const m = aggByKind[row.kind];
        m.set(row.key, (m.get(row.key) ?? 0) + row.views);
      }
    }

    const toSortedList = (map: Map<string, number>, limit = 12) =>
      Array.from(map.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([key, views]) => ({ key, views }));

    const topPages = toSortedList(aggByKind.PAGE, 14);
    const topCountries = toSortedList(aggByKind.COUNTRY, 12);
    const topReferrers = toSortedList(aggByKind.REFERRER, 12);
    const deviceSplit = toSortedList(aggByKind.DEVICE, 6);
    const rawTopTitles = toSortedList(aggByKind.TITLE, 12);
    const rawTopCritics = toSortedList(aggByKind.CRITIC, 10);

    // Enrich top title slugs & member IDs with friendly names
    const [resolvedTitles, resolvedMembers] = await Promise.all([
      rawTopTitles.length > 0
        ? prisma.title.findMany({
            where: { slug: { in: rawTopTitles.map((t) => t.key) } },
            select: { slug: true, title: true, releaseYear: true, type: true },
          })
        : Promise.resolve([]),
      rawTopCritics.length > 0
        ? prisma.user.findMany({
            where: { id: { in: rawTopCritics.map((c) => c.key) } },
            select: {
              id: true,
              name: true,
              isCritic: true,
              criticPublication: true,
            },
          })
        : Promise.resolve([]),
    ]);

    const titleMap = new Map(resolvedTitles.map((t) => [t.slug, t]));
    const memberMap = new Map(resolvedMembers.map((m) => [m.id, m]));

    const topTitles = rawTopTitles.map((item) => {
      const match = titleMap.get(item.key);
      return {
        slug: item.key,
        title: match?.title ?? item.key,
        releaseYear: match?.releaseYear ?? null,
        type: match?.type ?? null,
        views: item.views,
      };
    });

    const topProfiles = rawTopCritics.map((item) => {
      const match = memberMap.get(item.key);
      return {
        id: item.key,
        name: match?.name ?? item.key,
        isCritic: match?.isCritic ?? false,
        publication: match?.criticPublication ?? null,
        views: item.views,
      };
    });

    return NextResponse.json({
      days,
      generatedAt: now.toISOString(),
      users: {
        total: allUsers.length,
        approvedCritics,
        verifiedMembers,
        unverifiedMembers,
        admins,
        authBreakdown: {
          google: googleUsers,
          apple: appleUsers,
          emailPassword: emailPasswordUsers,
        },
        growth: {
          today: newUsersToday,
          last7d: newUsers7d,
          last30d: newUsers30d,
        },
        dailySignups: daySeries.map((day) => ({
          day,
          count: signupsByDay.get(day) ?? 0,
        })),
        directory: allUsers.slice(0, 100).map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          status: u.isCritic
            ? "CRITIC"
            : u.emailVerified
              ? "VERIFIED"
              : "UNVERIFIED",
          publication: u.criticPublication,
          authMethod: u.googleSub
            ? "Google"
            : u.appleSub
              ? "Apple"
              : "Email",
          reviewCount: u._count.reviews,
          watchlistCount: u._count.watchlist,
          diaryCount: u._count.diaryEntries,
          createdAt: u.createdAt.toISOString(),
        })),
      },
      engagement: {
        totalTitles,
        moviesCount,
        seriesCount,
        upcomingCount,
        foundersScoredCount,
        criticsOnlyCount,
        totalCriticReviews,
        totalRoomReviews,
        criticReviews7d,
        roomReviews7d,
        totalWatchlists,
        totalDiaryLogs,
        totalNotifyMe,
        totalFollows,
        iosDeviceTokens,
        pendingCriticApps,
        pendingCriticLinks,
        pendingCriticQueue,
      },
      traffic: {
        viewsToday,
        views7d,
        viewsPeriod,
        dailyViews: daySeries.map((day) => ({
          day,
          views: viewsByDay.get(day) ?? 0,
        })),
        topPages,
        topTitles,
        topProfiles,
        topCountries,
        topReferrers,
        deviceSplit,
      },
    });
  } catch (error) {
    console.error("GET /api/admin/analytics error:", error);
    return NextResponse.json(
      { error: "Failed to load founder analytics." },
      { status: 500 }
    );
  }
}
