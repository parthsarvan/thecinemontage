import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  createSessionToken,
  hashPassword,
  hashPasswordResetCode,
  setSessionCookie,
} from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const MAX_RESET_ATTEMPTS = 5;

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = String(body.email ?? "").trim().toLowerCase();
    const code = String(body.code ?? "").replace(/\s+/g, "").trim();
    const newPassword = String(body.newPassword ?? "");

    if (!email || !email.includes("@")) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    if (!/^\d{6}$/.test(code)) {
      return NextResponse.json(
        { error: "Please enter the 6-digit reset code sent to your email." },
        { status: 400 }
      );
    }

    if (newPassword.length < 6) {
      return NextResponse.json(
        { error: "New password must be at least 6 characters." },
        { status: 400 }
      );
    }

    const ip = getClientIp(request);
    const limit = checkRateLimit(
      `reset-pwd:${ip}:${email}`,
      10,
      15 * 60 * 1000
    );
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many reset attempts. Please try again later." },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        emailVerified: true,
        emailVerifiedAt: true,
        passwordResetCodeHash: true,
        passwordResetExpiresAt: true,
        passwordResetAttempts: true,
      },
    });

    if (
      !user ||
      user.role === "ADMIN" ||
      !user.passwordResetCodeHash ||
      !user.passwordResetExpiresAt
    ) {
      return NextResponse.json(
        { error: "Invalid or expired reset code. Please request a new code." },
        { status: 400 }
      );
    }

    if (user.passwordResetExpiresAt.getTime() < Date.now()) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          passwordResetCodeHash: null,
          passwordResetExpiresAt: null,
          passwordResetAttempts: 0,
        },
      });
      return NextResponse.json(
        { error: "Reset code expired. Please request a new 6-digit code." },
        { status: 400 }
      );
    }

    if (user.passwordResetAttempts >= MAX_RESET_ATTEMPTS) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          passwordResetCodeHash: null,
          passwordResetExpiresAt: null,
          passwordResetAttempts: 0,
        },
      });
      return NextResponse.json(
        { error: "Too many incorrect codes. Please request a fresh 6-digit code." },
        { status: 400 }
      );
    }

    const expectedHash = hashPasswordResetCode(user.id, code);
    const matches =
      expectedHash.length === user.passwordResetCodeHash.length &&
      crypto.timingSafeEqual(
        Buffer.from(expectedHash, "utf8"),
        Buffer.from(user.passwordResetCodeHash, "utf8")
      );

    if (!matches) {
      const nextAttempts = user.passwordResetAttempts + 1;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          passwordResetAttempts: nextAttempts,
          ...(nextAttempts >= MAX_RESET_ATTEMPTS
            ? {
                passwordResetCodeHash: null,
                passwordResetExpiresAt: null,
              }
            : {}),
        },
      });
      const remaining = Math.max(0, MAX_RESET_ATTEMPTS - nextAttempts);
      return NextResponse.json(
        {
          error:
            remaining > 0
              ? `Incorrect reset code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
              : "Too many incorrect codes. Please request a new 6-digit code.",
        },
        { status: 400 }
      );
    }

    const newHash = await hashPassword(newPassword);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: newHash,
        passwordResetCodeHash: null,
        passwordResetExpiresAt: null,
        passwordResetAttempts: 0,
        // Receiving & entering the emailed reset code also proves email ownership
        emailVerified: true,
        emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
      },
    });

    const token = await createSessionToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });
    await setSessionCookie(token);

    return NextResponse.json({
      ok: true,
      token,
      user: {
        userId: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        emailVerified: true,
      },
      message: "Password updated! You are now signed in.",
    });
  } catch (error) {
    console.error("POST /api/auth/reset-password error:", error);
    return NextResponse.json(
      { error: "Failed to reset password." },
      { status: 500 }
    );
  }
}
