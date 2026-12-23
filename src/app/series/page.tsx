import React from "react";
import type { Metadata } from "next";
import { CatalogShowcase } from "@/components/CatalogShowcase";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "TV Series — theCineMontage",
  description:
    "Explore ad-free TV Series reviews on theCineMontage — Latest shows, 4K big-TV must-binges, and star-ranked verdicts.",
  alternates: { canonical: "/series" },
};

export default async function SeriesPage() {
  return <CatalogShowcase mode="TV_SERIES" />;
}
