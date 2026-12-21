import React from "react";
import { CatalogShowcase } from "@/components/CatalogShowcase";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  return <CatalogShowcase mode="ALL" />;
}
