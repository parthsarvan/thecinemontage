import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPasswordResetCode } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { sendPasswordResetCodeEmail } from "@/lib/email";

const COOLDOWN_SECONDS = 60;
const EXPIRY_MINUTES = 15;

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = String(body.email ?? "").trim().toLowerCase();

    if (!email || !email.includes("@")) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    const ip = getClientIp(request);
    const limit = checkRateLimit(
      `forgot-pwd:${ip}:${email}`,
      6,
      15 * 60 * 1000
    );
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many reset requests. Please try again in a few minutes." },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        }
      );
    }

    const genericSuccess = {
      ok: true,
      expiresInMinutes: EXPIRY_MINUTES,
      cooldownSeconds: COOLDOWN_SECONDS,
      message: `If an account exists for ${email}, we sent a 6-digit password reset code. Check your inbox (and spam folder).`,
    };

    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        passwordResetLastSentAt: true,
      },
    });

    // Never reveal whether an email is registered, and block public password resets for ADMIN accounts
    if (!user || user.role === "ADMIN") {
      return NextResponse.json(genericSuccess);
    }

    if (user.passwordResetLastSentAt) {
      const elapsedSec = Math.floor(
        (Date.now() - user.passwordResetLastSentAt.getTime()) / 1000
      );
      if (elapsedSec < COOLDOWN_SECONDS) {
        const waitSec = COOLDOWN_SECONDS - elapsedSec;
        return NextResponse.json(
          {
            error: `Please wait ${waitSec}s before requesting another reset code.`,
            retryAfterSeconds: waitSec,
          },
          { status: 429 }
        );
      }
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashPasswordResetCode(user.id, code);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + EXPIRY_MINUTES * 60 * 1000);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetCodeHash: codeHash,
        passwordResetExpiresAt: expiresAt,
        passwordResetLastSentAt: now,
        passwordResetAttempts: 0,
      },
    });

    const sent = await sendPasswordResetCodeEmail({
      to: user.email,
      name: user.name,
      code,
    });

    if (!sent.delivered) {
      return NextResponse.json(
        { error: sent.error || "Could not send password reset email." },
        { status: 503 }
      );
    }

    return NextResponse.json({
      ...genericSuccess,
      ...(sent.devMode && sent.devPreviewCode
        ? { devPreviewCode: sent.devPreviewCode }
        : {}),
    });
  } catch (error) {
    console.error("POST /api/auth/forgot-password error:", error);
    return NextResponse.json(
      { error: "Failed to process password reset request." },
      { status: 500 }
    );
  }
}
