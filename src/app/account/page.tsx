import React from "react";
import { AccountClient } from "@/components/AccountClient";

export const metadata = {
  title: "Account Settings — theCineMontage",
  description:
    "Manage your theCineMontage profile, reviews in The Room, or permanently delete your account.",
};

export default function AccountPage() {
  return <AccountClient />;
}
