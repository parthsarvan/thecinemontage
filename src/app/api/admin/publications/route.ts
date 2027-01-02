import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getAllPublicPublications,
  slugifyPublication,
} from "@/lib/publications";

export const dynamic = "force-dynamic";

function normalizeOptionalUrl(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  let candidate = raw.trim();
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export async function GET() {
  try {
    const session = await getCurrentUser();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const publications = await getAllPublicPublications();
    return NextResponse.json({ publications });
  } catch (error) {
    console.error("GET /api/admin/publications error:", error);
    return NextResponse.json(
      { error: "Failed to load publications." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await getCurrentUser();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const name = String(body.name || "").trim().slice(0, 100);
    if (name.length < 2) {
      return NextResponse.json(
        { error: "Publication name must be at least 2 characters." },
        { status: 400 }
      );
    }

    const slug = slugifyPublication(String(body.slug || name));
    if (slug.length < 2) {
      return NextResponse.json(
        { error: "Invalid publication slug." },
        { status: 400 }
      );
    }

    const websiteUrl = normalizeOptionalUrl(body.websiteUrl);
    const logoUrl = normalizeOptionalUrl(body.logoUrl);
    const bio =
      typeof body.bio === "string" && body.bio.trim()
        ? body.bio.trim().slice(0, 600)
        : null;

    const contributorIds: string[] = Array.isArray(body.contributorIds)
      ? body.contributorIds.filter((id: unknown): id is string => typeof id === "string" && id.trim().length > 0)
      : [];

    const pub = await prisma.publication.upsert({
      where: { slug },
      update: {
        name,
        websiteUrl,
        logoUrl,
        bio,
      },
      create: {
        slug,
        name,
        websiteUrl,
        logoUrl,
        bio,
      },
    });

    if (Array.isArray(body.contributorIds)) {
      // Unlink any critics previously tied to this publication who are no longer selected
      await prisma.user.updateMany({
        where: {
          publicationId: pub.id,
          id: { notIn: contributorIds },
        },
        data: { publicationId: null },
      });
      if (contributorIds.length > 0) {
        await prisma.user.updateMany({
          where: {
            id: { in: contributorIds },
            isCritic: true,
          },
          data: {
            publicationId: pub.id,
            criticPublication: pub.name,
          },
        });
      }
    }

    return NextResponse.json({ publication: pub }, { status: 201 });
  } catch (error) {
    console.error("POST /api/admin/publications error:", error);
    return NextResponse.json(
      { error: "Failed to save publication." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await getCurrentUser();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const id = String(body.id || "").trim();
    if (!id) {
      return NextResponse.json({ error: "Missing publication id." }, { status: 400 });
    }

    await prisma.publication.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/admin/publications error:", error);
    return NextResponse.json(
      { error: "Failed to delete publication." },
      { status: 500 }
    );
  }
}
