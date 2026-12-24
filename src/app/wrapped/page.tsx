import React from "react";
import { WrappedClient } from "@/components/WrappedClient";

export const metadata = {
  title: "My Watch Diary & CineMontage Wrapped — theCineMontage",
  description:
    "Track every movie & TV series you watch (IMAX, Theater, or Couch) and generate your shareable CineMontage Wrapped stats.",
};

export const dynamic = "force-dynamic";

export default function WrappedPage() {
  return <WrappedClient />;
}
