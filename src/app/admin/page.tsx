import React from "react";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AdminStudioClient } from "@/components/AdminStudioClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Admin Studio — theCineMontage",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    notFound();
  }
  return <AdminStudioClient />;
}
