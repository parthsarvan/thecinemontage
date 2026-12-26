import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { fetchTmdbPersonProfile, type TmdbPersonProfile } from "@/lib/tmdb";
import { toPublicTitle } from "@/lib/serializers";

export const dynamic = "force-dynamic";

interface CachedPerson {
  profile: TmdbPersonProfile | null;
  expiresAt: number;
}

const PERSON_CACHE = new Map<string, CachedPerson>();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

function computeAge(
  birthday: string | null,
  referenceDate?: string | null
): number | null {
  if (!birthday) return null;
  const b = new Date(`${birthday}T00:00:00Z`);
  if (Number.isNaN(b.getTime())) return null;

  const ref = referenceDate
    ? new Date(`${referenceDate}T00:00:00Z`)
    : new Date();
  if (Number.isNaN(ref.getTime())) return null;

  let age = ref.getUTCFullYear() - b.getUTCFullYear();
  const m = ref.getUTCMonth() - b.getUTCMonth();
  if (m < 0 || (m === 0 && ref.getUTCDate() < b.getUTCDate())) {
    age -= 1;
  }
  return age >= 0 && age <= 130 ? age : null;
}

/**
 * GET /api/cast?personId=123&name=Tom+Holland&releaseYear=2026&excludeSlug=spider-man...
 * Returns actor age (current + age at title release), birthday, birthplace,
 * short bio, and other titles on theCineMontage starring this actor.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const personIdParam = searchParams.get("personId");
  const nameParam = (searchParams.get("name") || "").trim();
  const releaseDateParam = (searchParams.get("releaseDate") || "").trim();
  const releaseYearParam = Number(searchParams.get("releaseYear") || "");
  const excludeSlug = (searchParams.get("excludeSlug") || "").trim();
  const includeFilmography = searchParams.get("filmography") === "1";

  const personId =
    personIdParam && !Number.isNaN(Number(personIdParam))
      ? Number(personIdParam)
      : null;

  if (!personId && !nameParam) {
    return NextResponse.json(
      { error: "Provide personId or name." },
      { status: 400 }
    );
  }

  const cacheKey = personId
    ? `id:${personId}`
    : `name:${nameParam.toLowerCase()}`;
  const now = Date.now();
  const cached = PERSON_CACHE.get(cacheKey);

  let profile: TmdbPersonProfile | null;
  if (cached && cached.expiresAt > now) {
    profile = cached.profile;
  } else {
    profile = await fetchTmdbPersonProfile({
      personId,
      name: nameParam || null,
    });
    PERSON_CACHE.set(cacheKey, {
      profile,
      expiresAt: now + CACHE_TTL_MS,
    });
    if (profile?.tmdbPersonId) {
      PERSON_CACHE.set(`id:${profile.tmdbPersonId}`, {
        profile,
        expiresAt: now + CACHE_TTL_MS,
      });
    }
  }

  const currentAge = profile
    ? computeAge(profile.birthday, profile.deathday ?? null)
    : null;

  const refReleaseDate = /^\d{4}-\d{2}-\d{2}$/.test(releaseDateParam)
    ? releaseDateParam
    : Number.isFinite(releaseYearParam) && releaseYearParam >= 1900
      ? `${releaseYearParam}-07-01`
      : null;
  const ageAtRelease =
    profile && refReleaseDate
      ? computeAge(profile.birthday, refReleaseDate)
      : null;

  let titlesOnPlatform: ReturnType<typeof toPublicTitle>[] = [];
  if (includeFilmography) {
    const lookupName = profile?.name || nameParam;
    if (lookupName) {
      const rows = await prisma.title.findMany({
        where: {
          castMembers: { has: lookupName },
          ...(excludeSlug ? { slug: { not: excludeSlug } } : {}),
        },
        orderBy: [
          { isUpcoming: "asc" },
          { releaseDate: { sort: "desc", nulls: "last" } },
          { foundersCutScore: "desc" },
        ],
        take: 12,
      });
      titlesOnPlatform = rows.map(toPublicTitle);
    }
  }

  return NextResponse.json({
    person: profile
      ? {
          tmdbPersonId: profile.tmdbPersonId,
          name: profile.name,
          birthday: profile.birthday,
          deathday: profile.deathday,
          age: currentAge,
          isDeceased: Boolean(profile.deathday),
          ageAtRelease,
          placeOfBirth: profile.placeOfBirth,
          biography: profile.biography
            ? profile.biography.slice(0, 520)
            : null,
          profileUrl: profile.profileUrl,
        }
      : null,
    titles: titlesOnPlatform,
  });
}
