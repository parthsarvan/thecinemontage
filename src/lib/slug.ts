export function slugifyTitle(title: string, releaseYear?: number): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return releaseYear ? `${base}-${releaseYear}` : base || "untitled";
}
