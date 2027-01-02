import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  clearSessionCookie,
  createSessionToken,
  getCurrentUser,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { recalculateTitleScores } from "@/lib/recalculateScores";
import { getApprovedCriticScopes } from "@/lib/criticImporter";
import {
  extractPublicCriticUrls,
  extractSafeUrls,
  formatCriticLinkLabel,
  isCompetitorAggregatorUrl,
  resolvePublicCriticLinks,
} from "@/lib/critics";
import { sendCriticLinksPendingEmailToFounder } from "@/lib/email";

export async function GET() {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
        role: true,
        emailVerified: true,
        emailVerifiedAt: true,
        isCritic: true,
        criticPublication: true,
        criticApprovedAt: true,
        criticBio: true,
        criticProfileLinks: true,
        pendingCriticLinks: true,
        pendingCriticLinksAt: true,
        criticApplications: {
          where: { status: "APPROVED" },
          orderBy: { reviewedAt: "desc" },
          take: 1,
          select: { portfolioLinks: true },
        },
        googleSub: true,
        appleSub: true,
        createdAt: true,
        reviews: {
          orderBy: { updatedAt: "desc" },
          include: {
            title: {
              select: {
                id: true,
                slug: true,
                title: true,
                type: true,
                posterUrl: true,
                releaseYear: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    const approvedImportScopes = user.isCritic
      ? await getApprovedCriticScopes(user.id)
      : [];
    const approvedImportDomains = approvedImportScopes.map((s) => s.label);
    const approvedCriticLinks = user.isCritic
      ? resolvePublicCriticLinks(
          user.criticProfileLinks,
          user.criticApplications[0]?.portfolioLinks,
          6
        )
      : [];
    const pendingCriticLinks =
      user.isCritic && user.pendingCriticLinks !== null
        ? extractPublicCriticUrls(user.pendingCriticLinks, 6).map((url) => ({
            url,
            label: formatCriticLinkLabel(url),
          }))
        : [];

    return NextResponse.json({
      account: {
        userId: user.id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl ?? null,
        role: user.role,
        emailVerified: user.emailVerified,
        emailVerifiedAt: user.emailVerifiedAt
          ? user.emailVerifiedAt.toISOString()
          : null,
        isCritic: user.isCritic,
        criticPublication: user.criticPublication,
        criticApprovedAt: user.criticApprovedAt
          ? user.criticApprovedAt.toISOString()
          : null,
        criticBio: user.isCritic ? user.criticBio ?? "" : null,
        approvedCriticLinks,
        hasPendingCriticLinks: user.isCritic && user.pendingCriticLinks !== null,
        pendingCriticLinks,
        pendingCriticLinksAt: user.pendingCriticLinksAt
          ? user.pendingCriticLinksAt.toISOString()
          : null,
        approvedImportDomains,
        approvedImportScopes,
        hasOAuthProvider: Boolean(user.googleSub || user.appleSub),
        createdAt: user.createdAt.toISOString(),
        reviewCount: user.reviews.length,
        reviews: user.reviews.map((r) => ({
          id: r.id,
          score: r.score,
          comment: r.comment,
          updatedAt: r.updatedAt.toISOString(),
          title: r.title,
        })),
      },
    });
  } catch (error) {
    console.error("GET /api/account error:", error);
    return NextResponse.json(
      { error: "Failed to load account." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const body = await request.json();

    // 1. Approved Critic Public Bio (instant save, max 500 chars)
    if (body.criticBio !== undefined) {
      const current = await prisma.user.findUnique({
        where: { id: session.userId },
        select: { id: true, isCritic: true },
      });
      if (!current?.isCritic) {
        return NextResponse.json(
          { error: "Critic bio is available to Approved Critics." },
          { status: 403 }
        );
      }
      const cleanedBio = String(body.criticBio ?? "")
        .replace(/\r\n/g, "\n")
        .trim();
      if (cleanedBio.length > 500) {
        return NextResponse.json(
          { error: "Critic bio must be 500 characters or fewer." },
          { status: 400 }
        );
      }
      await prisma.user.update({
        where: { id: session.userId },
        data: { criticBio: cleanedBio || null },
      });
      return NextResponse.json({ ok: true, criticBio: cleanedBio });
    }

    // 2. Approved Critic Withdraw Pending Links
    if (body.cancelPendingLinks === true) {
      await prisma.user.update({
        where: { id: session.userId },
        data: { pendingCriticLinks: null, pendingCriticLinksAt: null },
      });
      return NextResponse.json({ ok: true });
    }

    // 3. Approved Critic Submit Official Profile Links (queued for Founder approval)
    if (body.pendingCriticLinks !== undefined) {
      const current = await prisma.user.findUnique({
        where: { id: session.userId },
        select: {
          id: true,
          name: true,
          email: true,
          isCritic: true,
          criticPublication: true,
        },
      });
      if (!current?.isCritic) {
        return NextResponse.json(
          { error: "Official profile links are available to Approved Critics." },
          { status: 403 }
        );
      }

      const raw = String(body.pendingCriticLinks ?? "").trim();
      if (!raw) {
        return NextResponse.json(
          {
            error:
              "Paste at least one link to your website, YouTube channel, podcast, or social profile.",
          },
          { status: 400 }
        );
      }

      const parsedAll = extractSafeUrls(raw, 20);
      if (parsedAll.length === 0) {
        return NextResponse.json(
          {
            error:
              "Please enter valid website or channel URLs (for example: https://yoursite.com or https://youtube.com/@yourchannel).",
          },
          { status: 400 }
        );
      }

      const blockedLinks = parsedAll.filter((u) => isCompetitorAggregatorUrl(u));
      const allowedLinks = parsedAll
        .filter((u) => !isCompetitorAggregatorUrl(u))
        .slice(0, 6);

      if (allowedLinks.length === 0) {
        return NextResponse.json(
          {
            error:
              "Third-party rating sites (Rotten Tomatoes, IMDb, Letterboxd, TMDB, Metacritic) aren't displayed publicly on critic profiles. Please share your own website, YouTube channel, podcast, Substack, or social profiles.",
          },
          { status: 400 }
        );
      }

      const normalizedText = allowedLinks.join("\n");
      const now = new Date();
      await prisma.user.update({
        where: { id: session.userId },
        data: {
          pendingCriticLinks: normalizedText,
          pendingCriticLinksAt: now,
        },
      });

      await sendCriticLinksPendingEmailToFounder({
        criticName: current.name,
        criticEmail: current.email,
        publication: current.criticPublication,
        requestedLinks: allowedLinks,
      });

      return NextResponse.json({
        ok: true,
        pendingCriticLinks: allowedLinks.map((url) => ({
          url,
          label: formatCriticLinkLabel(url),
        })),
        pendingCriticLinksAt: now.toISOString(),
        skippedCompetitorCount: blockedLinks.length,
      });
    }

    // 4. Standard Display Name Update
    const name = String(body.name ?? "").trim();

    if (name.length < 2 || name.length > 60) {
      return NextResponse.json(
        { error: "Display name must be between 2 and 60 characters." },
        { status: 400 }
      );
    }

    const updated = await prisma.user.update({
      where: { id: session.userId },
      data: { name },
      select: { id: true, email: true, name: true, role: true, emailVerified: true },
    });

    const token = await createSessionToken({
      userId: updated.id,
      email: updated.email,
      name: updated.name,
      role: updated.role,
    });
    await setSessionCookie(token, updated.role);

    return NextResponse.json({
      user: {
        userId: updated.id,
        email: updated.email,
        name: updated.name,
        role: updated.role,
        emailVerified: updated.emailVerified,
      },
    });
  } catch (error) {
    console.error("PATCH /api/account error:", error);
    return NextResponse.json(
      { error: "Failed to update account." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const ip = getClientIp(request);
    const limit = checkRateLimit(
      `delacc:${session.userId}:${ip}`,
      10,
      15 * 60 * 1000
    );
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many attempts. Please wait a few minutes." },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        }
      );
    }

    const body = await request.json().catch(() => ({}));
    const password = String(body.password ?? "");
    const confirmation = String(body.confirmation ?? "").trim().toUpperCase();

    if (confirmation !== "DELETE") {
      return NextResponse.json(
        { error: 'Please type "DELETE" to confirm permanent account deletion.' },
        { status: 400 }
      );
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: session.userId },
      include: {
        reviews: { select: { titleId: true } },
      },
    });

    if (!dbUser) {
      await clearSessionCookie();
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    const isOAuthAccount = Boolean(dbUser.googleSub || dbUser.appleSub);
    if (!isOAuthAccount) {
      if (!password) {
        return NextResponse.json(
          { error: "Please enter your password to delete your account." },
          { status: 400 }
        );
      }
      const passwordValid = await verifyPassword(password, dbUser.passwordHash);
      if (!passwordValid) {
        return NextResponse.json(
          { error: "Incorrect password. Account was not deleted." },
          { status: 401 }
        );
      }
    } else if (password) {
      // If an OAuth user happens to enter a password, still validate it
      const passwordValid = await verifyPassword(password, dbUser.passwordHash);
      if (!passwordValid) {
        return NextResponse.json(
          { error: "Incorrect password. Account was not deleted." },
          { status: 401 }
        );
      }
    }

    // Prevent locking out the platform by deleting the sole Admin account
    if (dbUser.role === "ADMIN") {
      const adminCount = await prisma.user.count({ where: { role: "ADMIN" } });
      if (adminCount <= 1) {
        return NextResponse.json(
          {
            error:
              "You are the only Founder Admin account. Create another admin before deleting this account.",
          },
          { status: 400 }
        );
      }
    }

    const affectedTitleIds = Array.from(
      new Set(dbUser.reviews.map((r) => r.titleId))
    );

    // Permanently delete the user (cascades all RoomReviews)
    await prisma.user.delete({ where: { id: dbUser.id } });

    // Recalculate both Critics & The Room scores on every affected title
    for (const titleId of affectedTitleIds) {
      await recalculateTitleScores(titleId);
    }

    await clearSessionCookie();

    return NextResponse.json({
      ok: true,
      message: "Your account and all reviews have been permanently deleted.",
    });
  } catch (error) {
    console.error("DELETE /api/account error:", error);
    return NextResponse.json(
      { error: "Failed to delete account." },
      { status: 500 }
    );
  }
}
