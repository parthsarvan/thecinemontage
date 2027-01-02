import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Eye,
  Scale,
  ShieldCheck,
  Star,
} from "lucide-react";

export const metadata: Metadata = {
  title: "Critics Code of Conduct | theCineMontage",
  description:
    "Editorial standards, independence, embargo integrity, and community guidelines for Approved Critics on theCineMontage.",
  alternates: { canonical: "/critics/code-of-conduct" },
};

const PRINCIPLES = [
  {
    icon: ShieldCheck,
    accent: "text-yellow-400",
    title: "1. Editorial Independence & Zero Pay-for-Praise",
    body: "Every score and written review must reflect your genuine, independent opinion. Approved Critics must never accept payment, gifts, or undisclosed incentives from studios, distributors, agencies, or filmmakers in exchange for favorable ratings.",
  },
  {
    icon: Eye,
    accent: "text-sky-400",
    title: "2. Watched-It-Yourself & Original Criticism",
    body: "Only rate and review movies or TV seasons you have genuinely watched. Reviews must be your own original work — plagiarized text, copy-pasted press releases, AI-spun duplicates, or coordinated review-bombing are strictly prohibited.",
  },
  {
    icon: Clock,
    accent: "text-purple-300",
    title: "3. Early Screening & Embargo Integrity",
    body: "Approved Critics enjoy early review access ahead of public release for press screenings and festivals. You agree to honor official studio and festival review embargoes, and to avoid revealing unwarned major plot spoilers before release.",
  },
  {
    icon: Scale,
    accent: "text-emerald-400",
    title: "4. Critique the Work, Not the Person",
    body: "Honest, sharp, and even harsh criticism of filmmaking, writing, directing, and performances is welcome. Hate speech, slurs, harassment, doxxing, or personal attacks against cast, crew, or fellow members are never allowed.",
  },
  {
    icon: Award,
    accent: "text-amber-300",
    title: "5. Conflict of Interest Disclosure",
    body: "If you worked on a film or series, have a direct financial stake, or hold a personal relationship with its creators, either abstain from scoring it or disclose that relationship transparently inside your review.",
  },
  {
    icon: CheckCircle2,
    accent: "text-indigo-300",
    title: "6. Merit-Based Status & Fair Moderation",
    body: "Approved Critic (★) status is free, merit-based, and reviewed manually by The Sarvan Brothers. To protect the integrity of the Critics Score, theCineMontage reserves the right to remove reviews or revoke Approved Critic status for violations of this Code.",
  },
];

export default function CriticsCodeOfConductPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 pt-28 pb-20 space-y-10">
      <div>
        <Link
          href="/critics"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-400 hover:text-yellow-300 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Approved Critics
        </Link>
      </div>

      {/* Header */}
      <header className="relative overflow-hidden rounded-3xl border border-purple-400/25 bg-gradient-to-br from-[#171329] via-[#101322] to-[#08090d] p-7 sm:p-10 shadow-2xl space-y-4">
        <div className="pointer-events-none absolute -top-20 -right-20 h-60 w-60 rounded-full bg-purple-500/15 blur-3xl" />
        <span className="relative inline-flex items-center gap-2 rounded-full border border-purple-400/35 bg-purple-500/15 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-widest text-purple-200">
          <Star className="h-3.5 w-3.5 fill-purple-400 text-purple-300" />
          Editorial Standards
        </span>
        <h1 className="relative text-3xl sm:text-4xl font-black tracking-tight text-white">
          theCineMontage Critics Code of Conduct
        </h1>
        <p className="relative text-sm sm:text-base text-zinc-300 leading-relaxed max-w-2xl">
          Our dedicated <strong className="text-purple-200">Approved Critics (★)</strong>{" "}
          score exists to give audiences honest, serious film &amp; TV criticism
          free from ads, paywalls, and review-bombing. Every accredited critic on
          theCineMontage agrees to uphold these core standards.
        </p>
      </header>

      {/* 6 Core Principles */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {PRINCIPLES.map((item) => (
          <article
            key={item.title}
            className="rounded-2xl border border-white/10 bg-[#10131d] p-5 sm:p-6 space-y-2.5"
          >
            <item.icon className={`h-5 w-5 ${item.accent}`} />
            <h2 className="text-sm sm:text-base font-extrabold text-white">
              {item.title}
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
              {item.body}
            </p>
          </article>
        ))}
      </section>

      {/* Content Licensing, Instant Removal & Zero AI Training */}
      <section
        id="content-licensing"
        className="rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.06] p-6 space-y-3"
      >
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-emerald-300">
          Content Ownership, Instant Removal &amp; Zero AI Training
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-xs sm:text-sm text-zinc-200 leading-relaxed">
          <li>
            <strong className="text-white">You Keep 100% Ownership:</strong>{" "}
            Critics and publications retain full copyright over every review.
            theCineMontage displays only a short excerpt and score alongside a
            standard, followed HTML link sending readers straight back to the
            original article on your website — never full-article republication.
          </li>
          <li>
            <strong className="text-white">Full Control &amp; Instant Removal:</strong>{" "}
            Any individual review or your entire critic profile (along with all
            imported verdicts) can be edited or permanently removed at any time
            from Account Settings with zero retention.
          </li>
          <li>
            <strong className="text-white">Zero AI Training Guarantee:</strong>{" "}
            Imported critic reviews and excerpts are{" "}
            <strong className="text-white">never</strong> used to train or
            fine-tune AI models, and are never sold or licensed to third parties.
          </li>
        </ul>
      </section>

      {/* Public Directory & Profile Transparency */}
      <section className="rounded-2xl border border-white/10 bg-[#10131d] p-6 space-y-2">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-yellow-300">
          Public Directory &amp; Credit
        </h2>
        <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
          Approved Critics are featured on our public{" "}
          <Link
            href="/critics"
            className="font-bold text-purple-300 hover:text-purple-200 underline underline-offset-2"
          >
            Approved Critics Directory
          </Link>{" "}
          in Founding join order alongside their publication/channel name,
          accredited platforms, and public portfolio links. Personal email
          addresses and private application notes are never shared publicly.
        </p>
      </section>

      {/* Footer CTA */}
      <section className="rounded-2xl border border-purple-400/20 bg-purple-500/[0.06] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-sm font-black text-white">
            Ready to join our Approved Critics panel?
          </p>
          <p className="text-xs text-zinc-400 mt-0.5">
            Free forever · Instant publication credit · Early screening access · HD Verdict Cards
          </p>
        </div>
        <Link
          href="/account#critic-apply"
          className="inline-flex items-center justify-center gap-2 rounded-full bg-purple-500 px-5 py-2.5 text-xs sm:text-sm font-black text-white hover:bg-purple-400 transition shrink-0"
        >
          Apply as a Critic
          <ArrowRight className="h-4 w-4" />
        </Link>
      </section>
    </div>
  );
}
