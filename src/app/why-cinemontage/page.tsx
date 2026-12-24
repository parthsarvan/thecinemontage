import React from "react";
import type { Metadata } from "next";
import { WhyCineMontageClient } from "@/components/WhyCineMontageClient";

export const metadata: Metadata = {
  title:
    "Why theCineMontage — Ad-Free Alternative to IMDb, Rotten Tomatoes, IGN & Letterboxd",
  description:
    "Compare theCineMontage side-by-side against IMDb, Rotten Tomatoes, IGN, Letterboxd, Trakt, Moctale, TOI, Indian Express, and Bollywood Hungama. 100% ad-free Movie & TV verdicts with IMAX vs. Couch scale, Tonight's Pick, Taste Match %, and Watch Diary.",
  alternates: {
    canonical: "/why-cinemontage",
  },
};

export default function WhyCineMontagePage() {
  return <WhyCineMontageClient />;
}
