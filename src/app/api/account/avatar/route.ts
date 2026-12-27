import { NextResponse } from "next/server";
import { mkdir, unlink, writeFile } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";

const AVATAR_DIR = path.join(process.cwd(), "uploads", "avatars");
const MAX_BYTES = 2 * 1024 * 1024; // 2 MB server cap (client compresses to ~20-40 KB 256x256)

function detectImageExt(buf: Buffer): "webp" | "jpg" | "png" | null {
  if (buf.length < 12) return null;
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return "png";
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "jpg";
  }
  // WEBP: RIFF....WEBP
  if (
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

async function removeOldAvatarFile(avatarUrl: string | null | undefined) {
  if (!avatarUrl || !avatarUrl.startsWith("/api/avatars/")) return;
  const filename = avatarUrl.slice("/api/avatars/".length);
  if (!/^[a-zA-Z0-9_-]+\.(webp|jpg|jpeg|png)$/.test(filename)) return;
  try {
    await unlink(path.join(AVATAR_DIR, filename));
  } catch {
    // ignore missing file
  }
}

export async function POST(request: Request) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const limit = checkRateLimit(`avatar:${session.userId}`, 15, 15 * 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many photo updates. Please try again shortly." },
        { status: 429 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please select an image file to upload." },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Image must be under 2 MB." },
        { status: 400 }
      );
    }

    const arrayBuf = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    const ext = detectImageExt(buffer);
    if (!ext) {
      return NextResponse.json(
        { error: "Unsupported format. Please upload a JPG, PNG, or WebP image." },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { avatarUrl: true },
    });

    await mkdir(AVATAR_DIR, { recursive: true });
    const safeUserId = session.userId.replace(/[^a-zA-Z0-9_-]/g, "");
    const filename = `${safeUserId}-${Date.now()}.${ext}`;
    await writeFile(path.join(AVATAR_DIR, filename), buffer);

    const avatarUrl = `/api/avatars/${filename}`;
    await prisma.user.update({
      where: { id: session.userId },
      data: { avatarUrl },
    });

    await removeOldAvatarFile(existing?.avatarUrl);

    return NextResponse.json({ avatarUrl });
  } catch (error) {
    console.error("POST /api/account/avatar error:", error);
    return NextResponse.json(
      { error: "Failed to upload profile photo." },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const existing = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { avatarUrl: true },
    });

    await prisma.user.update({
      where: { id: session.userId },
      data: { avatarUrl: null },
    });

    await removeOldAvatarFile(existing?.avatarUrl);

    return NextResponse.json({ avatarUrl: null });
  } catch (error) {
    console.error("DELETE /api/account/avatar error:", error);
    return NextResponse.json(
      { error: "Failed to remove profile photo." },
      { status: 500 }
    );
  }
}
