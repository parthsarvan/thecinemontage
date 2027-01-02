import React from "react";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AdminMonitoringClient } from "@/components/AdminMonitoringClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Admin Monitoring — theCineMontage",
  robots: { index: false, follow: false },
};

export default async function AdminMonitoringPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    notFound();
  }
  return <AdminMonitoringClient />;
}
