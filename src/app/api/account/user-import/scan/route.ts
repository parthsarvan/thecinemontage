import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { scanUserImportFile } from "@/lib/userImporter";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(req: Request) {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const rl = checkRateLimit(
    `user-import-scan:${session.userId}:${getClientIp(req)}`,
    15,
    10 * 60_000
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many file scans. Please wait a few minutes and try again." },
      { status: 429 }
    );
  }

  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Please select a .csv, .xlsx, or Letterboxd .zip file to upload." },
        { status: 400 }
      );
    }

    if (file.size === 0) {
      return NextResponse.json(
        { error: "The selected file is empty." },
        { status: 400 }
      );
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "File is too large (maximum 5 MB)." },
        { status: 400 }
      );
    }

    const lower = file.name.toLowerCase();
    if (
      !lower.endsWith(".csv") &&
      !lower.endsWith(".xlsx") &&
      !lower.endsWith(".zip")
    ) {
      return NextResponse.json(
        {
          error:
            "Unsupported file type. Please upload a .csv, .xlsx (Excel), or Letterboxd .zip export.",
        },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { id: true, isCritic: true },
    });
    if (!user) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    const arrayBuf = await file.arrayBuffer();
    const result = await scanUserImportFile({
      userId: user.id,
      isCritic: user.isCritic,
      fileName: file.name,
      fileBuffer: Buffer.from(arrayBuf),
    });

    return NextResponse.json({ result });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Could not parse the uploaded file.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
