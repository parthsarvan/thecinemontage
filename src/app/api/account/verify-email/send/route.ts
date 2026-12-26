import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { sendVerificationCodeEmail } from "@/lib/email";

const COOLDOWN_SECONDS = 60;
const EXPIRY_MINUTES = 15;

function hashOtpCode(userId: string, code: string): string {
  return crypto
    .createHash("sha256")
    .update(`${userId}:${code}:tcm-email-verify`)
    .digest("hex");
}

export async function POST(request: Request) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }

    const ip = getClientIp(request);
    const limit = checkRateLimit(
      `verify-send:${session.userId}:${ip}`,
      6,
      60 * 60 * 1000
    );
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many verification emails requested. Please try again later." },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        email: true,
        name: true,
        emailVerified: true,
        verificationLastSentAt: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    if (user.emailVerified) {
      return NextResponse.json({
        alreadyVerified: true,
        message: "Your email is already verified!",
      });
    }

    // Enforce 60-second resend cooldown
    if (user.verificationLastSentAt) {
      const elapsedSec = Math.floor(
        (Date.now() - user.verificationLastSentAt.getTime()) / 1000
      );
      if (elapsedSec < COOLDOWN_SECONDS) {
        const waitSec = COOLDOWN_SECONDS - elapsedSec;
        return NextResponse.json(
          {
            error: `Please wait ${waitSec}s before requesting another code.`,
            retryAfterSeconds: waitSec,
          },
          { status: 429 }
        );
      }
    }

    // Generate cryptographically secure 6-digit OTP
    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashOtpCode(user.id, code);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + EXPIRY_MINUTES * 60 * 1000);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        verificationCodeHash: codeHash,
        verificationCodeExpiresAt: expiresAt,
        verificationLastSentAt: now,
        verificationAttempts: 0,
      },
    });

    const sent = await sendVerificationCodeEmail({
      to: user.email,
      name: user.name,
      code,
    });

    if (!sent.delivered) {
      return NextResponse.json(
        { error: sent.error || "Could not send verification email." },
        { status: 503 }
      );
    }

    return NextResponse.json({
      ok: true,
      email: user.email,
      expiresInMinutes: EXPIRY_MINUTES,
      cooldownSeconds: COOLDOWN_SECONDS,
      ...(sent.devMode && sent.devPreviewCode
        ? { devPreviewCode: sent.devPreviewCode }
        : {}),
      message: sent.devMode
        ? `Local dev mode: verification code generated (check terminal or preview below).`
        : `We sent a 6-digit verification code to ${user.email}.`,
    });
  } catch (error) {
    console.error("POST /api/account/verify-email/send error:", error);
    return NextResponse.json(
      { error: "Failed to send verification code." },
      { status: 500 }
    );
  }
}
