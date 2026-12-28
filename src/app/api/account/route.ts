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
    await setSessionCookie(token);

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
      { error: "Failed to update display name." },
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
