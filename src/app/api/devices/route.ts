import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    }

    const body = await request.json();
    const token = String(body.token ?? "").trim();
    const rawPlatform = String(body.platform ?? "IOS").toUpperCase();
    const platform = rawPlatform === "ANDROID" ? "ANDROID" : "IOS";
    const sandbox = Boolean(body.sandbox);

    if (!token || token.length < 32 || token.length > 512) {
      return NextResponse.json(
        { error: "Valid push device token is required." },
        { status: 400 }
      );
    }

    await prisma.deviceToken.upsert({
      where: { token },
      update: {
        userId: user.userId,
        platform,
        sandbox,
      },
      create: {
        userId: user.userId,
        token,
        platform,
        sandbox,
      },
    });

    return NextResponse.json({ registered: true });
  } catch (error) {
    console.error("POST /api/devices error:", error);
    return NextResponse.json(
      { error: "Failed to register push token." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const token = String(body.token ?? "").trim();
    if (token) {
      await prisma.deviceToken.deleteMany({
        where: { token, userId: user.userId },
      });
    }

    return NextResponse.json({ removed: true });
  } catch (error) {
    console.error("DELETE /api/devices error:", error);
    return NextResponse.json(
      { error: "Failed to remove push token." },
      { status: 500 }
    );
  }
}
