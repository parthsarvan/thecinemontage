import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { recalculateTitleScoresForUser } from "@/lib/recalculateScores";
import { sendCriticDecisionEmail } from "@/lib/email";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getCurrentUser();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const action = String(body.action ?? "").toUpperCase();
    const adminNotes =
      typeof body.adminNotes === "string" && body.adminNotes.trim()
        ? body.adminNotes.trim().slice(0, 400)
        : null;

    if (action !== "APPROVE" && action !== "DECLINE" && action !== "REVOKE") {
      return NextResponse.json(
        { error: "Action must be APPROVE, DECLINE, or REVOKE." },
        { status: 400 }
      );
    }

    const app = await prisma.criticApplication.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, email: true, isCritic: true } },
      },
    });

    if (!app) {
      return NextResponse.json(
        { error: "Critic application not found." },
        { status: 404 }
      );
    }

    const now = new Date();
    const nextStatus =
      action === "APPROVE"
        ? "APPROVED"
        : action === "DECLINE"
          ? "DECLINED"
          : "REVOKED";

    await prisma.criticApplication.update({
      where: { id: app.id },
      data: {
        status: nextStatus,
        adminNotes,
        reviewedAt: now,
      },
    });

    const nextIsCritic = action === "APPROVE";
    await prisma.user.update({
      where: { id: app.userId },
      data: {
        isCritic: nextIsCritic,
        criticPublication: nextIsCritic ? app.publicationName : null,
        criticApprovedAt: nextIsCritic ? now : null,
        ...(nextIsCritic
          ? { emailVerified: true, emailVerifiedAt: now }
          : {}),
      },
    });

    // Seamlessly re-bucket any existing reviews by this user between Critics & The Room!
    const recalculatedTitles = await recalculateTitleScoresForUser(app.userId);

    // Send branded decision email for APPROVE / DECLINE
    if (action === "APPROVE" || action === "DECLINE") {
      await sendCriticDecisionEmail({
        to: app.user.email,
        name: app.user.name,
        publicationName: app.publicationName,
        approved: action === "APPROVE",
        adminNotes,
      });
    }

    return NextResponse.json({
      ok: true,
      status: nextStatus,
      isCritic: nextIsCritic,
      recalculatedTitles,
    });
  } catch (error) {
    console.error("PATCH /api/admin/critics/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update critic application." },
      { status: 500 }
    );
  }
}
