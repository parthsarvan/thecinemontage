import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { sendCriticApplicationNoticeToFounder } from "@/lib/email";

export async function GET() {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const latest = await prisma.criticApplication.findFirst({
      where: { userId: session.userId },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      application: latest
        ? {
            id: latest.id,
            publicationName: latest.publicationName,
            existingPlatforms: latest.existingPlatforms,
            portfolioLinks: latest.portfolioLinks,
            bio: latest.bio,
            status: latest.status,
            adminNotes: latest.adminNotes,
            reviewedAt: latest.reviewedAt?.toISOString() ?? null,
            createdAt: latest.createdAt.toISOString(),
          }
        : null,
    });
  } catch (error) {
    console.error("GET /api/account/critic-application error:", error);
    return NextResponse.json(
      { error: "Failed to load critic application." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }

    const ip = getClientIp(request);
    const limit = checkRateLimit(
      `critic-apply:${session.userId}:${ip}`,
      5,
      24 * 60 * 60 * 1000
    );
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many applications submitted recently. Please wait before trying again." },
        { status: 429 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        name: true,
        email: true,
        emailVerified: true,
        isCritic: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    // Strictly require Verified Member status before applying to be a Critic!
    if (!user.emailVerified) {
      return NextResponse.json(
        {
          error:
            "Please verify your email address first to become a Verified Member before applying as an Approved Critic.",
        },
        { status: 403 }
      );
    }

    if (user.isCritic) {
      return NextResponse.json(
        { error: "You are already an Approved Critic on theCineMontage!" },
        { status: 400 }
      );
    }

    const existingPending = await prisma.criticApplication.findFirst({
      where: { userId: user.id, status: "PENDING" },
    });
    if (existingPending) {
      return NextResponse.json(
        {
          error:
            "You already have a Critic application under review. We'll email you once it's reviewed!",
        },
        { status: 409 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const publicationName = String(body.publicationName ?? "").trim().slice(0, 80);
    const existingPlatforms = String(body.existingPlatforms ?? "").trim().slice(0, 140) || null;
    const portfolioLinks = String(body.portfolioLinks ?? "").trim().slice(0, 800);
    const bio = String(body.bio ?? "").trim().slice(0, 1000);

    if (publicationName.length < 2) {
      return NextResponse.json(
        { error: "Please enter your publication, YouTube channel, blog, or critic handle." },
        { status: 400 }
      );
    }
    if (portfolioLinks.length < 6) {
      return NextResponse.json(
        {
          error:
            "Please include at least one link to your past movie/TV reviews or existing critic profile (RT, IMDb, IGN, YouTube, Letterboxd, blog, etc.).",
        },
        { status: 400 }
      );
    }
    if (bio.length < 20) {
      return NextResponse.json(
        { error: "Please share a short 1–2 sentence intro about your reviewing background (at least 20 characters)." },
        { status: 400 }
      );
    }

    const created = await prisma.criticApplication.create({
      data: {
        userId: user.id,
        publicationName,
        existingPlatforms,
        portfolioLinks,
        bio,
        status: "PENDING",
      },
    });

    // Notify Founder via Resend (non-blocking)
    await sendCriticApplicationNoticeToFounder({
      applicantName: user.name,
      applicantEmail: user.email,
      publicationName,
      existingPlatforms,
      portfolioLinks,
      bio,
    });

    return NextResponse.json(
      {
        application: {
          id: created.id,
          publicationName: created.publicationName,
          existingPlatforms: created.existingPlatforms,
          portfolioLinks: created.portfolioLinks,
          bio: created.bio,
          status: created.status,
          adminNotes: created.adminNotes,
          reviewedAt: null,
          createdAt: created.createdAt.toISOString(),
        },
        message:
          "Application submitted! The Founder will review your portfolio and email you once a decision is made.",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/account/critic-application error:", error);
    return NextResponse.json(
      { error: "Failed to submit critic application." },
      { status: 500 }
    );
  }
}
