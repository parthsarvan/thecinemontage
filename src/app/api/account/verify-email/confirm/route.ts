import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const MAX_ATTEMPTS = 5;

function hashOtpCode(userId: string, code: string): string {
  return crypto
    .createHash("sha256")
    .update(`${userId}:${code}:tcm-email-verify`)
    .digest("hex");
}

function timingSafeHexEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(request: Request) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const rawCode = String(body.code ?? "").replace(/\s+/g, "").trim();

    if (!/^\d{6}$/.test(rawCode)) {
      return NextResponse.json(
        { error: "Please enter the 6-digit verification code." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        emailVerified: true,
        verificationCodeHash: true,
        verificationCodeExpiresAt: true,
        verificationAttempts: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    if (user.emailVerified) {
      return NextResponse.json({
        ok: true,
        user: {
          userId: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          emailVerified: true,
        },
        message: "Your email is already verified!",
      });
    }

    if (!user.verificationCodeHash || !user.verificationCodeExpiresAt) {
      return NextResponse.json(
        { error: "No active verification code. Click Send Code to get a new one." },
        { status: 400 }
      );
    }

    if (user.verificationAttempts >= MAX_ATTEMPTS) {
      return NextResponse.json(
        {
          error:
            "Too many incorrect attempts for this code. Please request a fresh verification code.",
        },
        { status: 429 }
      );
    }

    if (Date.now() > user.verificationCodeExpiresAt.getTime()) {
      return NextResponse.json(
        { error: "This verification code has expired. Please request a new code." },
        { status: 400 }
      );
    }

    const candidateHash = hashOtpCode(user.id, rawCode);
    const matched = timingSafeHexEquals(candidateHash, user.verificationCodeHash);

    if (!matched) {
      const nextAttempts = user.verificationAttempts + 1;
      await prisma.user.update({
        where: { id: user.id },
        data: { verificationAttempts: nextAttempts },
      });
      const remaining = Math.max(0, MAX_ATTEMPTS - nextAttempts);
      return NextResponse.json(
        {
          error:
            remaining > 0
              ? `Invalid code. ${remaining} ${remaining === 1 ? "attempt" : "attempts"} remaining.`
              : "Too many incorrect attempts. Please request a fresh verification code.",
        },
        { status: 400 }
      );
    }

    const verifiedAt = new Date();
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        emailVerifiedAt: verifiedAt,
        verificationCodeHash: null,
        verificationCodeExpiresAt: null,
        verificationAttempts: 0,
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        emailVerified: true,
      },
    });

    return NextResponse.json({
      ok: true,
      user: {
        userId: updated.id,
        email: updated.email,
        name: updated.name,
        role: updated.role,
        emailVerified: updated.emailVerified,
      },
      message: "Email verified! You are now a Verified Member on theCineMontage.",
    });
  } catch (error) {
    console.error("POST /api/account/verify-email/confirm error:", error);
    return NextResponse.json(
      { error: "Failed to verify email code." },
      { status: 500 }
    );
  }
}
