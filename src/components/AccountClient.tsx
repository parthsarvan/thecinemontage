"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  User as UserIcon,
  Shield,
  AlertTriangle,
  Trash2,
  CheckCircle2,
  Loader2,
  ExternalLink,
  Lock,
  Calendar,
  Mail,
  Bookmark,
  KeyRound,
  X,
  ShieldBan,
  Sparkles,
  BadgeCheck,
  Send,
  Star,
  Camera,
  Link2,
  Clock,
  FileText,
} from "lucide-react";
import { useAuth } from "./AuthProvider";
import { CriticBadge, VerifiedBadge } from "./VerifiedBadge";
import { UserAvatar } from "./UserAvatar";
import { CriticReviewImporter } from "./CriticReviewImporter";
import { UserReviewImporter } from "./UserReviewImporter";
import {
  formatScore,
  getVerdict,
  isCatalogClassicMovie,
  type MediaType,
} from "@/lib/scoring";
import type { PublicTitleDTO } from "@/lib/serializers";

interface AccountReview {
  id: string;
  score: number;
  comment: string | null;
  updatedAt: string;
  title: {
    id: string;
    slug: string;
    title: string;
    type: MediaType;
    posterUrl: string;
    releaseYear: number;
  };
}

interface AccountDetails {
  userId: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  role: "MEMBER" | "ADMIN";
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  isCritic: boolean;
  criticPublication: string | null;
  criticApprovedAt: string | null;
  criticBio?: string | null;
  approvedCriticLinks?: Array<{ url: string; label: string }>;
  hasPendingCriticLinks?: boolean;
  pendingCriticLinks?: Array<{ url: string; label: string }>;
  pendingCriticLinksAt?: string | null;
  approvedImportDomains?: string[];
  approvedImportScopes?: Array<{
    kind: "DOMAIN" | "AUTHOR_PATH";
    host: string;
    pathPrefix?: string;
    label: string;
    suggestedUrl: string;
  }>;
  createdAt: string;
  reviewCount: number;
  reviews: AccountReview[];
}

interface CriticApplicationSummary {
  id: string;
  publicationName: string;
  existingPlatforms: string | null;
  portfolioLinks: string;
  bio: string;
  status: "PENDING" | "APPROVED" | "DECLINED" | "REVOKED";
  adminNotes: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export function AccountClient() {
  const router = useRouter();
  const { user, loading: authLoading, refreshUser, openAuthModal, unblockUser } =
    useAuth();
  const [account, setAccount] = useState<AccountDetails | null>(null);
  const [loadingAccount, setLoadingAccount] = useState(true);
  const [blockedUsers, setBlockedUsers] = useState<
    Array<{ id: string; name: string; blockedAt: string }>
  >([]);

  const [displayName, setDisplayName] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [nameFeedback, setNameFeedback] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  // Profile photo upload state
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarFeedback, setAvatarFeedback] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  const compressAvatarSquare = async (file: File): Promise<Blob> => {
    const imgUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Could not read image file."));
        el.src = imgUrl;
      });
      const size = 256;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unsupported.");

      const minSide = Math.min(img.naturalWidth, img.naturalHeight);
      const sx = (img.naturalWidth - minSide) / 2;
      const sy = (img.naturalHeight - minSide) / 2;
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/webp", 0.86)
      );
      if (blob && blob.type === "image/webp") return blob;
      const jpegBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/jpeg", 0.88)
      );
      if (!jpegBlob) throw new Error("Failed to compress photo.");
      return jpegBlob;
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  };

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setAvatarError(null);
    setAvatarFeedback(null);
    setUploadingAvatar(true);
    try {
      const compressed = await compressAvatarSquare(file);
      const ext = compressed.type === "image/webp" ? "webp" : "jpg";
      const form = new FormData();
      form.append("file", new File([compressed], `avatar.${ext}`, { type: compressed.type }));
      const res = await fetch("/api/account/avatar", {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        setAvatarError(data.error || "Could not upload profile photo.");
        return;
      }
      setAccount((prev) => (prev ? { ...prev, avatarUrl: data.avatarUrl } : prev));
      setAvatarFeedback("Profile photo updated!");
      await refreshUser();
      router.refresh();
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarError(null);
    setAvatarFeedback(null);
    setUploadingAvatar(true);
    try {
      const res = await fetch("/api/account/avatar", { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setAvatarError(data.error || "Could not remove photo.");
        return;
      }
      setAccount((prev) => (prev ? { ...prev, avatarUrl: null } : prev));
      setAvatarFeedback("Profile photo removed.");
      await refreshUser();
      router.refresh();
    } catch {
      setAvatarError("Network error while removing photo.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const [watchlist, setWatchlist] = useState<PublicTitleDTO[]>([]);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPass, setSavingPass] = useState(false);
  const [passFeedback, setPassFeedback] = useState<string | null>(null);
  const [passError, setPassError] = useState<string | null>(null);

  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletedSuccess, setDeletedSuccess] = useState(false);

  // Email verification (Standard -> Verified Member) state
  const [sendingCode, setSendingCode] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Approved Critic application state
  const [criticApp, setCriticApp] = useState<CriticApplicationSummary | null>(null);
  const [showCriticForm, setShowCriticForm] = useState(false);
  const [publicationName, setPublicationName] = useState("");
  const [existingPlatforms, setExistingPlatforms] = useState("");
  const [portfolioLinks, setPortfolioLinks] = useState("");
  const [criticBio, setCriticBio] = useState("");
  const [submittingCritic, setSubmittingCritic] = useState(false);
  const [criticError, setCriticError] = useState<string | null>(null);
  const [criticFeedback, setCriticFeedback] = useState<string | null>(null);

  // Approved Critic Public Bio & Official Links (admin-verified) state
  const [publicCriticBio, setPublicCriticBio] = useState("");
  const [savingCriticBio, setSavingCriticBio] = useState(false);
  const [criticBioFeedback, setCriticBioFeedback] = useState<string | null>(null);
  const [criticBioError, setCriticBioError] = useState<string | null>(null);
  const [criticLinksInput, setCriticLinksInput] = useState("");
  const [submittingLinks, setSubmittingLinks] = useState(false);
  const [linksFeedback, setLinksFeedback] = useState<string | null>(null);
  const [linksError, setLinksError] = useState<string | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const loadAccount = useCallback(async () => {
    setLoadingAccount(true);
    try {
      const [accRes, wlRes, blockRes, criticRes] = await Promise.all([
        fetch("/api/account", { cache: "no-store" }),
        fetch("/api/watchlist", { cache: "no-store" }),
        fetch("/api/members/blocked", { cache: "no-store" }),
        fetch("/api/account/critic-application", { cache: "no-store" }),
      ]);
      if (!accRes.ok) {
        setAccount(null);
        return;
      }
      const data = await accRes.json();
      setAccount(data.account);
      setDisplayName(data.account.name);
      if (data.account.isCritic) {
        setPublicCriticBio(data.account.criticBio ?? "");
        const initialLinks =
          data.account.hasPendingCriticLinks &&
          Array.isArray(data.account.pendingCriticLinks) &&
          data.account.pendingCriticLinks.length > 0
            ? data.account.pendingCriticLinks.map((l: { url: string }) => l.url)
            : Array.isArray(data.account.approvedCriticLinks)
              ? data.account.approvedCriticLinks.map((l: { url: string }) => l.url)
              : [];
        setCriticLinksInput(initialLinks.join("\n"));
      }

      if (wlRes.ok) {
        const wlData = await wlRes.json();
        setWatchlist(wlData.titles ?? []);
      }
      if (blockRes.ok) {
        const bData = await blockRes.json();
        setBlockedUsers(bData.blocked ?? []);
      }
      if (criticRes.ok) {
        const cData = await criticRes.json();
        setCriticApp(cData.application ?? null);
      }
    } finally {
      setLoadingAccount(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      loadAccount();
    } else if (!authLoading) {
      setAccount(null);
      setLoadingAccount(false);
    }
  }, [user, authLoading, loadAccount]);

  const handleSaveCriticBio = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCriticBio(true);
    setCriticBioError(null);
    setCriticBioFeedback(null);
    try {
      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ criticBio: publicCriticBio }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCriticBioError(data.error || "Could not save critic bio.");
        return;
      }
      setPublicCriticBio(data.criticBio ?? "");
      setCriticBioFeedback(
        data.criticBio
          ? "Bio saved! It is now live on your public critic profile."
          : "Bio cleared from your public critic profile."
      );
      await loadAccount();
    } catch {
      setCriticBioError("Network error while saving bio.");
    } finally {
      setSavingCriticBio(false);
    }
  };

  const handleSubmitCriticLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingLinks(true);
    setLinksError(null);
    setLinksFeedback(null);
    try {
      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pendingCriticLinks: criticLinksInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLinksError(data.error || "Could not submit profile links.");
        return;
      }
      const skippedMsg =
        data.skippedCompetitorCount > 0
          ? ` (${data.skippedCompetitorCount} third-party rating site link${data.skippedCompetitorCount === 1 ? " was" : "s were"} excluded.)`
          : "";
      setLinksFeedback(
        `Submitted for quick ownership verification! Once approved, your links will appear live on your critic profile and directory card.${skippedMsg}`
      );
      await loadAccount();
    } catch {
      setLinksError("Network error while submitting links.");
    } finally {
      setSubmittingLinks(false);
    }
  };

  const handleWithdrawPendingLinks = async () => {
    setSubmittingLinks(true);
    setLinksError(null);
    setLinksFeedback(null);
    try {
      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cancelPendingLinks: true }),
      });
      if (res.ok) {
        setLinksFeedback("Pending link request withdrawn.");
        await loadAccount();
      }
    } finally {
      setSubmittingLinks(false);
    }
  };

  const handleSendVerificationCode = async () => {
    setSendingCode(true);
    setVerifyError(null);
    setVerifyFeedback(null);
    try {
      const res = await fetch("/api/account/verify-email/send", {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setVerifyError(data.error || "Could not send verification code.");
        if (typeof data.retryAfterSeconds === "number") {
          setResendCooldown(data.retryAfterSeconds);
        }
        return;
      }
      if (data.alreadyVerified) {
        setAccount((prev) => (prev ? { ...prev, emailVerified: true } : prev));
        await refreshUser();
        setVerifyFeedback("Your email is already verified!");
        return;
      }
      setCodeSent(true);
      setResendCooldown(data.cooldownSeconds ?? 60);
      setDevPreviewCode(data.devPreviewCode ?? null);
      setVerifyFeedback(data.message || "Verification code sent!");
    } catch {
      setVerifyError("Network error while sending verification code.");
    } finally {
      setSendingCode(false);
    }
  };

  const handleConfirmVerificationCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyingCode(true);
    setVerifyError(null);
    setVerifyFeedback(null);
    try {
      const res = await fetch("/api/account/verify-email/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: otpCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setVerifyError(data.error || "Invalid verification code.");
        return;
      }
      setAccount((prev) =>
        prev
          ? {
              ...prev,
              emailVerified: true,
              emailVerifiedAt: new Date().toISOString(),
            }
          : prev
      );
      setCodeSent(false);
      setOtpCode("");
      setDevPreviewCode(null);
      setVerifyFeedback(
        data.message || "Email verified! You are now a Verified Member."
      );
      await refreshUser();
    } catch {
      setVerifyError("Network error while verifying code.");
    } finally {
      setVerifyingCode(false);
    }
  };

  const handleSubmitCriticApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingCritic(true);
    setCriticError(null);
    setCriticFeedback(null);
    try {
      const res = await fetch("/api/account/critic-application", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          publicationName,
          existingPlatforms,
          portfolioLinks,
          bio: criticBio,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCriticError(data.error || "Could not submit critic application.");
        return;
      }
      setCriticApp(data.application);
      setShowCriticForm(false);
      setCriticFeedback(
        data.message || "Application submitted! We'll email you once reviewed."
      );
    } catch {
      setCriticError("Network error while submitting application.");
    } finally {
      setSubmittingCritic(false);
    }
  };

  const handleUpdateName = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingName(true);
    setNameError(null);
    setNameFeedback(null);
    try {
      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: displayName }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNameError(data.error || "Could not update name.");
        return;
      }
      setAccount((prev) => (prev ? { ...prev, name: data.user.name } : prev));
      await refreshUser();
      setNameFeedback("Display name updated.");
    } catch {
      setNameError("Network error while updating profile.");
    } finally {
      setSavingName(false);
    }
  };

  const handleRemoveFromWatchlist = async (titleId: string) => {
    const res = await fetch(
      `/api/watchlist?titleId=${encodeURIComponent(titleId)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setWatchlist((prev) => prev.filter((t) => t.id !== titleId));
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPass(true);
    setPassError(null);
    setPassFeedback(null);
    try {
      const res = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPassError(data.error || "Could not update password.");
        return;
      }
      setPassFeedback("Password updated successfully.");
      setCurrentPassword("");
      setNewPassword("");
    } catch {
      setPassError("Network error while updating password.");
    } finally {
      setSavingPass(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password: deletePassword,
          confirmation: deleteConfirm,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDeleteError(data.error || "Could not delete account.");
        return;
      }
      setDeletedSuccess(true);
      await refreshUser();
      setTimeout(() => {
        router.push("/");
      }, 2200);
    } catch {
      setDeleteError("Network error while deleting account.");
    } finally {
      setDeleting(false);
    }
  };

  if (deletedSuccess) {
    return (
      <div className="mx-auto max-w-md px-4 pt-28 pb-20 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
          <CheckCircle2 className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-black text-white">Account Deleted</h1>
        <p className="text-sm text-zinc-400">
          Your theCineMontage account and all of your Room reviews have been
          permanently removed. Redirecting you home…
        </p>
      </div>
    );
  }

  if (authLoading || loadingAccount) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center pt-20">
        <Loader2 className="h-7 w-7 animate-spin text-yellow-400" />
      </div>
    );
  }

  if (!user || !account) {
    return (
      <div className="mx-auto max-w-md px-4 pt-28 pb-20 text-center space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-white/5 text-yellow-400">
          <Lock className="h-7 w-7" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-white">
          Your theCineMontage Account
        </h1>
        <p className="text-sm text-zinc-400">
          Sign in to manage your profile, view your Room reviews, or permanently
          delete your account. Don&apos;t have an account yet? Create one for
          free.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <button
            type="button"
            onClick={() => openAuthModal("register")}
            className="flex-1 rounded-full bg-yellow-400 px-5 py-2.5 text-sm font-bold text-black hover:bg-yellow-300 transition cursor-pointer"
          >
            Create Account
          </button>
          <button
            type="button"
            onClick={() => openAuthModal("login")}
            className="flex-1 rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10 transition cursor-pointer"
          >
            Sign In
          </button>
        </div>
        <p className="text-xs text-zinc-500 pt-2">
          Questions about your data? Read our{" "}
          <Link href="/privacy" className="text-yellow-400 hover:underline">
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 pt-24 md:pt-32 pb-20 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-yellow-400">
            <UserIcon className="h-3.5 w-3.5" />
            Account &amp; Privacy
          </span>
          <h1 className="mt-1.5 text-2xl sm:text-3xl font-black tracking-tight text-white">
            Account Settings
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1">
            Manage your profile, Room reviews, and data preferences.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href={`/member/${account.userId}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/35 bg-indigo-500/15 px-3 py-1.5 text-xs font-bold text-indigo-200 hover:bg-indigo-500/25 transition whitespace-nowrap"
          >
            <UserIcon className="h-3.5 w-3.5" />
            Profile &amp; Followers
          </Link>
          <Link
            href="/wrapped"
            className="inline-flex items-center gap-1.5 rounded-full border border-yellow-400/35 bg-yellow-400/15 px-3 py-1.5 text-xs font-bold text-yellow-200 hover:bg-yellow-400/25 transition whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Diary &amp; Wrapped
          </Link>
          <Link
            href="/privacy"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10 transition whitespace-nowrap"
          >
            <Shield className="h-3.5 w-3.5 text-yellow-400" />
            Privacy
          </Link>
        </div>
      </div>

      {/* Profile Summary + Photo Upload + Edit Name */}
      <section className="rounded-2xl border border-white/10 bg-[#10131d] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="relative group shrink-0">
              <UserAvatar
                name={account.name}
                avatarUrl={account.avatarUrl}
                sizeClass="h-16 w-16"
                textClass="text-lg"
                shapeClass="rounded-full"
                ringClass="ring-2 ring-yellow-400/40 shadow-md"
                gradientClass="bg-gradient-to-br from-yellow-400 to-amber-600"
              />
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => avatarInputRef.current?.click()}
                className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border border-white/20 bg-[#141827] text-yellow-300 shadow-lg hover:bg-yellow-400 hover:text-black transition cursor-pointer disabled:opacity-50"
                title="Upload profile photo"
                aria-label="Upload profile photo"
              >
                {uploadingAvatar ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
              </button>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleAvatarSelected}
                className="hidden"
              />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-extrabold text-white truncate flex items-center gap-1.5">
                  <span className="truncate">{account.name}</span>
                  {account.isCritic ? (
                    <CriticBadge size="md" publication={account.criticPublication} />
                  ) : account.emailVerified ? (
                    <VerifiedBadge size="md" />
                  ) : null}
                </h2>
                {account.role === "ADMIN" ? (
                  <span className="rounded-full border border-yellow-400/35 bg-yellow-400/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-yellow-300">
                    Founder Admin
                  </span>
                ) : account.isCritic ? (
                  <CriticBadge variant="pill" publication={account.criticPublication} />
                ) : account.emailVerified ? (
                  <VerifiedBadge variant="pill" />
                ) : (
                  <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-300">
                    Standard Member
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400">
                <span className="inline-flex items-center gap-1 break-all">
                  <Mail className="h-3.5 w-3.5 shrink-0" />
                  {account.email}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 shrink-0" />
                  Joined{" "}
                  {new Date(account.createdAt).toLocaleDateString("en-US", {
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={() => avatarInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-bold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-300 transition cursor-pointer disabled:opacity-50"
                >
                  <Camera className="h-3 w-3" />
                  {account.avatarUrl ? "Change Photo" : "Upload Profile Photo"}
                </button>
                {account.avatarUrl && (
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={handleRemoveAvatar}
                    className="inline-flex items-center gap-1 rounded-full border border-rose-500/25 bg-rose-500/10 px-2.5 py-1 text-[11px] font-bold text-rose-300 hover:bg-rose-500/20 transition cursor-pointer disabled:opacity-50"
                  >
                    Remove
                  </button>
                )}
                {avatarFeedback && (
                  <span className="text-[11px] font-semibold text-emerald-300">
                    {avatarFeedback}
                  </span>
                )}
                {avatarError && (
                  <span className="text-[11px] font-semibold text-rose-300">
                    {avatarError}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <form
          onSubmit={handleUpdateName}
          className="pt-4 border-t border-white/10 flex flex-col sm:flex-row gap-3 sm:items-end"
        >
          <div className="flex-1">
            <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Display Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5 text-sm text-white focus:border-yellow-400 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={savingName}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-black hover:bg-yellow-400 disabled:opacity-60 transition cursor-pointer"
          >
            {savingName && <Loader2 className="h-4 w-4 animate-spin" />}
            Save Name
          </button>
        </form>

        {nameError && (
          <p className="text-xs text-rose-400">{nameError}</p>
        )}
        {nameFeedback && (
          <p className="text-xs text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {nameFeedback}
          </p>
        )}
      </section>

      {/* Email Verification (Standard -> Verified Member) */}
      <section className="rounded-2xl border border-white/10 bg-[#10131d] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
              <BadgeCheck
                className={`h-5 w-5 ${
                  account.emailVerified ? "text-sky-400" : "text-zinc-400"
                }`}
              />
              Email Verification
            </h2>
            <p className="text-xs text-zinc-400">
              {account.emailVerified
                ? "Your email is verified. Your Verified Member badge is displayed next to your name across The Room reviews and your profile."
                : "You currently have full access as a Standard Member. Verify your email with a quick 6-digit code to upgrade to a Verified Member badge."}
            </p>
          </div>

          {account.emailVerified ? (
            <VerifiedBadge variant="pill" className="self-start sm:self-center shrink-0" />
          ) : (
            <button
              type="button"
              disabled={sendingCode || resendCooldown > 0}
              onClick={handleSendVerificationCode}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-black text-white hover:bg-sky-400 disabled:opacity-55 transition cursor-pointer shrink-0 self-start sm:self-center"
            >
              {sendingCode ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              {resendCooldown > 0
                ? `Resend in ${resendCooldown}s`
                : codeSent
                  ? "Resend 6-Digit Code"
                  : "Verify Email"}
            </button>
          )}
        </div>

        {!account.emailVerified && codeSent && (
          <form
            onSubmit={handleConfirmVerificationCode}
            className="pt-4 border-t border-white/10 flex flex-col sm:flex-row gap-3 sm:items-end"
          >
            <div className="flex-1">
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Enter 6-Digit Code sent to {account.email}
              </label>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={7}
                required
                value={otpCode}
                onChange={(e) =>
                  setOtpCode(e.target.value.replace(/[^\d\s]/g, ""))
                }
                placeholder="e.g. 482917"
                className="w-full rounded-xl border border-white/15 bg-[#08090d] px-4 py-2.5 text-base font-black tracking-[0.22em] text-white placeholder-zinc-600 focus:border-sky-400 focus:outline-none tabular-nums"
              />
            </div>
            <button
              type="submit"
              disabled={verifyingCode || otpCode.replace(/\s+/g, "").length !== 6}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-yellow-400 px-5 py-2.5 text-sm font-black text-black hover:bg-yellow-300 disabled:opacity-50 transition cursor-pointer"
            >
              {verifyingCode && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirm &amp; Upgrade
            </button>
          </form>
        )}

        {devPreviewCode && !account.emailVerified && (
          <div className="rounded-xl border border-yellow-400/35 bg-yellow-400/10 px-3.5 py-2.5 text-xs text-yellow-200">
            <strong>Local Dev Preview Code:</strong>{" "}
            <span className="font-mono font-black tracking-widest text-yellow-300">
              {devPreviewCode}
            </span>{" "}
            (In production, this arrives by email from{" "}
            <code>noreply@thecinemontage.com</code> via Resend.)
          </div>
        )}

        {verifyError && (
          <p className="text-xs text-rose-400">{verifyError}</p>
        )}
        {verifyFeedback && (
          <p className="text-xs text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            {verifyFeedback}
          </p>
        )}
      </section>

      {/* Become an Approved Critic (Free, Merit-Based — Requires Verified Member) */}
      <section
        id="critic-apply"
        className="scroll-mt-24 rounded-2xl border border-purple-400/25 bg-[#10131d] p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
              <Star className="h-5 w-5 fill-purple-400 text-purple-300" />
              theCineMontage Approved Critics
            </h2>
            <p className="text-xs text-zinc-400 max-w-2xl">
              {account.isCritic
                ? `You are an Approved Critic (${account.criticPublication || "theCineMontage Critic"}). Your reviews count toward the dedicated Critics Score pillar on every movie & TV series.`
                : "Free & merit-based — never paid. If you review films/TV on YouTube, a blog, podcast, Rotten Tomatoes, IMDb, IGN, or Letterboxd, apply to join our Approved Critics circle."}
            </p>
          </div>

          {account.isCritic ? (
            <CriticBadge
              variant="pill"
              publication={account.criticPublication}
              className="self-start sm:self-center shrink-0"
            />
          ) : !account.emailVerified ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-zinc-400 shrink-0 self-start sm:self-center">
              <Lock className="h-3 w-3" />
              Verify Email Above First
            </span>
          ) : criticApp?.status === "PENDING" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 text-[11px] font-extrabold text-amber-200 shrink-0 self-start sm:self-center">
              Application Under Review
            </span>
          ) : (
            <button
              type="button"
              onClick={() => {
                setShowCriticForm((prev) => !prev);
                setCriticError(null);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-purple-500 px-4 py-2.5 text-xs font-black text-white hover:bg-purple-400 transition cursor-pointer shrink-0 self-start sm:self-center"
            >
              <Star className="h-3.5 w-3.5 fill-white" />
              {showCriticForm
                ? "Hide Form"
                : criticApp?.status === "DECLINED" || criticApp?.status === "REVOKED"
                  ? "Re-Apply as Critic"
                  : "Apply as a Critic"}
            </button>
          )}
        </div>

        {/* Approved Critic Public Bio (Instant Save) + Official Links (Admin-Verified) */}
        {account.isCritic && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-white/10">
            {/* Public Bio Card */}
            <form
              onSubmit={handleSaveCriticBio}
              className="rounded-xl border border-white/10 bg-[#08090d] p-4 space-y-3 flex flex-col justify-between"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-extrabold text-white flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5 text-purple-300" />
                    Public Critic Bio
                  </label>
                  <span className="text-[10px] font-bold text-emerald-300 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5">
                    Instant Save
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Introduce yourself and your publication. Saved immediately and shown right under your name on your{" "}
                  <Link
                    href={`/member/${account.userId}`}
                    className="text-yellow-300 hover:underline font-semibold"
                  >
                    public critic profile
                  </Link>
                  .
                </p>
                <textarea
                  value={publicCriticBio}
                  onChange={(e) => setPublicCriticBio(e.target.value)}
                  maxLength={500}
                  rows={4}
                  placeholder="Film & TV critic writing at Your Outlet. Covering indie cinema, sci-fi, and theatrical releases..."
                  className="w-full rounded-xl border border-white/10 bg-[#10131d] px-3 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-purple-400 focus:outline-none resize-y"
                />
                <div className="flex items-center justify-between text-[10px] text-zinc-500">
                  <span>Shown publicly on your profile</span>
                  <span className="tabular-nums">
                    {publicCriticBio.length} / 500
                  </span>
                </div>
                {criticBioError && (
                  <p className="text-[11px] text-rose-300">{criticBioError}</p>
                )}
                {criticBioFeedback && (
                  <p className="text-[11px] text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    {criticBioFeedback}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={savingCriticBio}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-purple-500 px-4 py-2 text-xs font-black text-white hover:bg-purple-400 disabled:opacity-50 transition cursor-pointer self-start"
              >
                {savingCriticBio && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save Public Bio
              </button>
            </form>

            {/* Official Profile Links Card (Admin Approval Required) */}
            <form
              onSubmit={handleSubmitCriticLinks}
              className="rounded-xl border border-white/10 bg-[#08090d] p-4 space-y-3 flex flex-col justify-between"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-extrabold text-white flex items-center gap-1.5">
                    <Link2 className="h-3.5 w-3.5 text-yellow-300" />
                    Official Profile Links
                  </label>
                  <span className="text-[10px] font-bold text-amber-200 rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5">
                    Verified by Team
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  We spotlight your own independent publications, website, YouTube channel, podcast, and social profiles — sending readers straight to your home rather than third-party aggregators. Add up to 6 links (1 URL per line); we verify ownership before publishing.
                </p>

                {/* Currently Live Approved Links */}
                {(account.approvedCriticLinks ?? []).length > 0 && (
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                      Currently Live on Your Profile
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(account.approvedCriticLinks ?? []).map((link) => (
                        <a
                          key={link.url}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/20 transition"
                        >
                          {link.label}
                          <ExternalLink className="h-2.5 w-2.5 opacity-80" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Pending Approval Banner */}
                {account.hasPendingCriticLinks && (
                  <div className="rounded-lg border border-amber-400/35 bg-amber-400/10 px-3 py-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-amber-200">
                        <Clock className="h-3 w-3" />
                        Pending Founder Verification
                      </span>
                      <button
                        type="button"
                        disabled={submittingLinks}
                        onClick={handleWithdrawPendingLinks}
                        className="text-[10px] font-bold text-zinc-300 hover:text-white underline cursor-pointer"
                      >
                        Withdraw
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(account.pendingCriticLinks ?? []).map((link) => (
                        <span
                          key={link.url}
                          className="rounded-full border border-amber-300/30 bg-black/30 px-2 py-0.5 text-[10px] font-semibold text-amber-100"
                        >
                          {link.label}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <textarea
                  value={criticLinksInput}
                  onChange={(e) => setCriticLinksInput(e.target.value)}
                  rows={3}
                  placeholder={"https://yoursite.com\nhttps://youtube.com/@yourchannel\nhttps://instagram.com/yourhandle"}
                  className="w-full rounded-xl border border-white/10 bg-[#10131d] px-3 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none resize-y"
                />

                {linksError && (
                  <p className="text-[11px] text-rose-300">{linksError}</p>
                )}
                {linksFeedback && (
                  <p className="text-[11px] text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    {linksFeedback}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submittingLinks}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-yellow-400 px-4 py-2 text-xs font-black text-black hover:bg-yellow-300 disabled:opacity-50 transition cursor-pointer self-start"
              >
                {submittingLinks && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {account.hasPendingCriticLinks
                  ? "Update Pending Links"
                  : "Submit Links for Approval"}
              </button>
            </form>
          </div>
        )}

        {!account.isCritic && criticApp && (
          <div className="rounded-xl border border-white/10 bg-[#08090d] p-4 text-xs space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-white">
                Outlet: {criticApp.publicationName}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                  criticApp.status === "PENDING"
                    ? "bg-amber-400/15 text-amber-300 border border-amber-400/35"
                    : criticApp.status === "APPROVED"
                      ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/35"
                      : "bg-rose-500/15 text-rose-300 border border-rose-500/35"
                }`}
              >
                {criticApp.status}
              </span>
            </div>
            {criticApp.existingPlatforms && (
              <p className="text-zinc-400">
                Existing platforms: {criticApp.existingPlatforms}
              </p>
            )}
            {criticApp.adminNotes && (
              <p className="text-zinc-300 pt-1 border-t border-white/10">
                Founder Note: {criticApp.adminNotes}
              </p>
            )}
          </div>
        )}

        {!account.isCritic && account.emailVerified && showCriticForm && (
          <form
            onSubmit={handleSubmitCriticApplication}
            className="pt-4 border-t border-white/10 space-y-3.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  Publication, YouTube Channel, or Critic Handle *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={publicationName}
                  onChange={(e) => setPublicationName(e.target.value)}
                  placeholder="e.g. Cinema Talk YouTube, Film Blog"
                  className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-purple-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  Existing Critic Accounts (optional)
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={existingPlatforms}
                  onChange={(e) => setExistingPlatforms(e.target.value)}
                  placeholder="e.g. Rotten Tomatoes, IMDb, IGN, Letterboxd"
                  className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-purple-400 focus:outline-none"
                />
                <p className="mt-1 text-[10px] text-zinc-500">
                  Used privately for accreditation verification only — not displayed publicly.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1">
                Links to Past Reviews / Critic Profile(s) *
              </label>
              <textarea
                rows={3}
                required
                minLength={6}
                maxLength={800}
                value={portfolioLinks}
                onChange={(e) => setPortfolioLinks(e.target.value)}
                placeholder="Paste URLs (one per line) — e.g. https://yoursite.com, https://outlet.com/author/your-name/, or your Rotten Tomatoes / IMDb / YouTube profile..."
                className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-purple-400 focus:outline-none resize-y"
              />
              <div className="mt-2 rounded-xl border border-purple-400/20 bg-purple-500/[0.06] px-3.5 py-2.5 text-[11px] text-zinc-300 space-y-1">
                <p className="font-bold text-purple-200">
                  Tip — Which links unlock our 1-Click Review Importer after approval:
                </p>
                <p>
                  • <strong className="text-white">Own a website, blog, or Substack?</strong> Include your main site URL (e.g. <code>https://yoursite.com</code> or <code>https://name.substack.com</code>).
                </p>
                <p>
                  • <strong className="text-white">Freelance critic at a publication?</strong> Include your personal author page URL (e.g. <code>https://outlet.com/author/your-name/</code>) or personal Letterboxd profile (<code>https://letterboxd.com/your-handle/</code>) to import <em>only</em> your own reviews.
                </p>
                <p className="text-zinc-400">
                  • Aggregator &amp; social links (Rotten Tomatoes, IMDb, YouTube) are great for verifying your credentials — and once approved, you can also import your full rating history via CSV/Excel/Letterboxd export or attach a direct article link on any title page.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1">
                Short Intro About Your Reviewing Background *
              </label>
              <textarea
                rows={3}
                required
                minLength={20}
                maxLength={1000}
                value={criticBio}
                onChange={(e) => setCriticBio(e.target.value)}
                placeholder="Tell us what cinema you cover (Hollywood, Bollywood, World Cinema, TV) and how long you've been reviewing..."
                className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-purple-400 focus:outline-none resize-y"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-zinc-500">
                By applying, you agree to our{" "}
                <Link
                  href="/critics/code-of-conduct"
                  className="text-purple-300 hover:text-purple-200 underline underline-offset-2 font-semibold"
                >
                  Critics Code of Conduct
                </Link>
                . Approved critics appear on our public Critics directory with their publication &amp; portfolio link.
              </p>
              <button
                type="submit"
                disabled={submittingCritic}
                className="inline-flex items-center gap-2 rounded-xl bg-yellow-400 px-5 py-2.5 text-sm font-black text-black hover:bg-yellow-300 disabled:opacity-60 transition cursor-pointer"
              >
                {submittingCritic && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit Critic Application
              </button>
            </div>
          </form>
        )}

        {criticError && <p className="text-xs text-rose-400">{criticError}</p>}
        {criticFeedback && (
          <p className="text-xs text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            {criticFeedback}
          </p>
        )}
      </section>

      {/* Approved Critic 1-Click Website / RSS Review Importer */}
      {account.isCritic && (
        <CriticReviewImporter
          publicationName={account.criticPublication}
          approvedDomains={account.approvedImportDomains ?? []}
          approvedScopes={account.approvedImportScopes ?? []}
          onImported={loadAccount}
        />
      )}

      {/* Universal User & Critic Bulk File Importer (Letterboxd .zip / IMDb CSV / Excel / CSV) */}
      <UserReviewImporter isCritic={account.isCritic} onImported={loadAccount} />

      {/* My Watchlist */}
      <section
        id="watchlist"
        className="rounded-2xl border border-white/10 bg-[#10131d] p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
            <Bookmark className="h-4 w-4 text-yellow-400" />
            My Watchlist ({watchlist.length})
          </h2>
          <Link
            href="/explore"
            className="text-xs font-semibold text-yellow-400 hover:underline"
          >
            Browse Catalog →
          </Link>
        </div>

        {watchlist.length === 0 ? (
          <p className="text-sm text-zinc-400">
            Your watchlist is empty. Tap <strong>Add to Watchlist</strong> on any
            movie or TV series page to save it here.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {watchlist.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#08090d] p-3"
              >
                <Link href={`/title/${item.slug}`} className="shrink-0">
                  <img
                    src={item.posterUrl}
                    alt={item.title}
                    className="h-16 w-11 rounded-lg object-cover border border-white/10"
                  />
                </Link>
                <Link
                  href={`/title/${item.slug}`}
                  className="min-w-0 flex-1 group"
                >
                  <p className="text-sm font-bold text-white truncate group-hover:text-yellow-300 transition">
                    {item.title}
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    {item.type === "TV_SERIES" ? "TV Series" : "Movie"} •{" "}
                    {item.releaseYear}
                  </p>
                  {item.isUpcoming ? (
                    <span className="mt-1 inline-block rounded border border-amber-400/35 bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                      Coming Soon
                    </span>
                  ) : item.hasFoundersCut !== false ? (
                    <span
                      className={`mt-1 inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold ${item.foundersCutVerdict.badgeClass}`}
                    >
                      {formatScore(item.foundersCutScore)} / 5 •{" "}
                      {item.foundersCutVerdict.shortTag}
                    </span>
                  ) : item.criticScore !== null ? (
                    <span className="mt-1 inline-block rounded border border-purple-400/35 bg-purple-500/15 px-1.5 py-0.5 text-[10px] font-bold text-purple-200">
                      Critics: {formatScore(item.criticScore)} / 5
                    </span>
                  ) : null}
                </Link>
                <button
                  type="button"
                  onClick={() => handleRemoveFromWatchlist(item.id)}
                  className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:border-rose-500/40 hover:text-rose-400 transition cursor-pointer shrink-0"
                  title="Remove from watchlist"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Change Password */}
      <section className="rounded-2xl border border-white/10 bg-[#10131d] p-5 sm:p-6 space-y-4">
        <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-yellow-400" />
          Change Password
        </h2>
        <form onSubmit={handleChangePassword} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Current Password
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                New Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full rounded-xl border border-white/10 bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
              />
            </div>
          </div>

          {passError && <p className="text-xs text-rose-400">{passError}</p>}
          {passFeedback && (
            <p className="text-xs text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {passFeedback}
            </p>
          )}

          <button
            type="submit"
            disabled={savingPass}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/15 disabled:opacity-60 transition cursor-pointer"
          >
            {savingPass && <Loader2 className="h-4 w-4 animate-spin" />}
            Update Password
          </button>
        </form>
      </section>

      {/* My Reviews (Approved Critic Reviews vs The Room) */}
      <section className="rounded-2xl border border-white/10 bg-[#10131d] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
            {account.isCritic && (
              <Star className="h-4 w-4 fill-purple-400 text-purple-300" />
            )}
            {account.isCritic
              ? `Your Approved Critic Reviews (${account.reviewCount})`
              : `Your Reviews in The Room (${account.reviewCount})`}
          </h2>
        </div>

        {account.reviews.length === 0 ? (
          <p className="text-sm text-zinc-400">
            You haven&apos;t posted any reviews yet.{" "}
            <Link href="/explore" className="text-yellow-400 hover:underline">
              Browse titles
            </Link>{" "}
            to rate your first Movie or TV Series.
          </p>
        ) : (
          <div className="space-y-3">
            {account.reviews.map((rev) => {
              const v = getVerdict(rev.score, rev.title.type, {
                isClassic: isCatalogClassicMovie(
                  rev.title.type,
                  rev.title.releaseYear
                ),
              });
              return (
                <Link
                  key={rev.id}
                  href={`/title/${rev.title.slug}`}
                  className="flex items-start gap-3.5 rounded-xl border border-white/10 bg-[#08090d] p-3.5 hover:border-yellow-400/40 transition"
                >
                  <img
                    src={rev.title.posterUrl}
                    alt={rev.title.title}
                    className="h-16 w-11 rounded-lg object-cover border border-white/10 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-white truncate">
                        {rev.title.title} ({rev.title.releaseYear})
                      </h3>
                      <span
                        className={`shrink-0 rounded-md border px-2 py-0.5 text-xs font-black tabular-nums ${v.badgeClass}`}
                      >
                        {formatScore(rev.score)} / 5
                      </span>
                    </div>
                    {!account.isCritic && (
                      <p className={`text-[11px] font-semibold mt-0.5 ${v.accentText}`}>
                        {v.message}
                      </p>
                    )}
                    {rev.comment && (
                      <p className="text-xs text-zinc-400 mt-1 line-clamp-2">
                        {rev.comment}
                      </p>
                    )}
                  </div>
                  <ExternalLink className="h-4 w-4 text-zinc-500 shrink-0 mt-0.5" />
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Blocked Users Management */}
      <section className="rounded-2xl border border-white/10 bg-[#10131d] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
              <ShieldBan className="h-4 w-4 text-rose-400" />
              Blocked Users ({blockedUsers.length})
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Blocked members cannot follow you and their reviews in The Room
              are hidden from your view.
            </p>
          </div>
        </div>

        {blockedUsers.length === 0 ? (
          <p className="text-xs text-zinc-500">
            You haven&apos;t blocked anyone.
          </p>
        ) : (
          <div className="space-y-2.5">
            {blockedUsers.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#08090d] px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">
                    {b.name}
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    Blocked{" "}
                    {new Date(b.blockedAt).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await unblockUser(b.id);
                    if (ok) {
                      setBlockedUsers((prev) =>
                        prev.filter((item) => item.id !== b.id)
                      );
                    }
                  }}
                  className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-300 transition cursor-pointer"
                >
                  Unblock
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Danger Zone: Permanent Account Deletion (App Store 5.1.1(v) Compliant) */}
      <section
        id="delete-account"
        className="rounded-2xl border border-rose-500/35 bg-rose-950/15 p-5 sm:p-6 space-y-5"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-rose-200">
              Delete Account Permanently
            </h2>
            <p className="text-xs sm:text-sm text-rose-200/75 mt-1 leading-relaxed">
              Deleting your account permanently removes your profile, sign-in
              credentials, and all {account.reviewCount} of your{" "}
              {account.isCritic ? (
                <strong>Approved Critic reviews</strong>
              ) : (
                <>
                  reviews from <strong>The Room</strong>
                </>
              )}
              . This action cannot be undone.
            </p>
          </div>
        </div>

        <form onSubmit={handleDeleteAccount} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-rose-200 mb-1.5">
                Current Password *
              </label>
              <input
                type="password"
                required
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-xl border border-rose-500/30 bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-rose-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-rose-200 mb-1.5">
                Type <span className="font-black text-white">DELETE</span> to
                confirm *
              </label>
              <input
                type="text"
                required
                value={deleteConfirm}
                onChange={(e) => setDeleteConfirm(e.target.value)}
                placeholder="DELETE"
                className="w-full rounded-xl border border-rose-500/30 bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-rose-400 focus:outline-none uppercase"
              />
            </div>
          </div>

          {deleteError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200">
              {deleteError}
            </div>
          )}

          <button
            type="submit"
            disabled={deleting || deleteConfirm.trim().toUpperCase() !== "DELETE"}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-rose-500 disabled:opacity-50 transition cursor-pointer w-full sm:w-auto"
          >
            {deleting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
            Permanently Delete My Account
          </button>
        </form>
      </section>
    </div>
  );
}
