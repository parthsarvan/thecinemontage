import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import path from "path";

const AVATAR_DIR = path.join(process.cwd(), "uploads", "avatars");

const CONTENT_TYPES: Record<string, string> = {
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ file: string }> }
) {
  const { file } = await context.params;
  const match = file.match(/^([a-zA-Z0-9_-]+)\.(webp|jpg|jpeg|png)$/);
  if (!match) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const ext = match[2];
  const fullPath = path.join(AVATAR_DIR, file);

  try {
    const data = await readFile(fullPath);
    return new NextResponse(data, {
      status: 200,
      headers: {
        "Content-Type": CONTENT_TYPES[ext] || "image/webp",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}
