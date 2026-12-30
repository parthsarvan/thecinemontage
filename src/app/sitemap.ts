import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const SITE_URL = "https://thecinemontage.com";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: SITE_URL,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${SITE_URL}/movies`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/series`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/book-tickets`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/critics`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/for-critics`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/methodology`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/critics/code-of-conduct`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${SITE_URL}/explore`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/why-cinemontage`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/founder`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${SITE_URL}/privacy`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];

  try {
    const [titles, critics] = await Promise.all([
      prisma.title.findMany({
        select: {
          slug: true,
          updatedAt: true,
          isFeatured: true,
          isUpcoming: true,
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.user.findMany({
        where: { isCritic: true },
        select: {
          id: true,
          updatedAt: true,
        },
        orderBy: { criticApprovedAt: "asc" },
      }),
    ]);

    const titleRoutes: MetadataRoute.Sitemap = titles.map((t) => ({
      url: `${SITE_URL}/title/${t.slug}`,
      lastModified: t.updatedAt,
      changeFrequency: t.isUpcoming ? "daily" : "weekly",
      priority: t.isFeatured ? 0.85 : 0.75,
    }));

    const criticRoutes: MetadataRoute.Sitemap = critics.map((c) => ({
      url: `${SITE_URL}/member/${c.id}`,
      lastModified: c.updatedAt,
      changeFrequency: "weekly",
      priority: 0.7,
    }));

    return [...staticRoutes, ...criticRoutes, ...titleRoutes];
  } catch {
    return staticRoutes;
  }
}
