import React from "react";
import type { Metadata } from "next";
import { CatalogShowcase } from "@/components/CatalogShowcase";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Movies — theCineMontage",
  description:
    "Explore ad-free Movie reviews on theCineMontage — Latest releases, IMAX/Dolby must-watches, and star-ranked verdicts.",
  alternates: { canonical: "/movies" },
};

export default async function MoviesPage() {
  return <CatalogShowcase mode="MOVIE" />;
}
