import React from "react";
import Link from "next/link";
import { ShieldCheck, Trash2, EyeOff, Lock, Mail } from "lucide-react";

export const metadata = {
  title: "Privacy Policy — theCineMontage",
  description:
    "Privacy Policy for theCineMontage website, iOS app, and Android app — ad-free movie & TV reviews with full user control and permanent account deletion.",
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 pt-24 md:pt-32 pb-20 space-y-8">
      <div className="border-b border-white/10 pb-6 space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-yellow-400/30 bg-yellow-400/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-yellow-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          Privacy Policy
        </span>
        <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
          Your Privacy on theCineMontage
        </h1>
        <p className="text-xs sm:text-sm text-zinc-400">
          Applies to theCineMontage Web, iOS, and Android Apps (by The Sarvan
          Brothers) • Last updated: December 24, 2026
        </p>
      </div>

      {/* Highlights strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          {
            icon: EyeOff,
            title: "Zero Ads & Zero Trackers",
            desc: "We never run third-party ad networks, behavioral profiling, or cross-app tracking.",
          },
          {
            icon: Lock,
            title: "Minimal Data Only",
            desc: "Browsing as a guest collects no personal info. Accounts only store what you give us.",
          },
          {
            icon: Trash2,
            title: "Permanent Deletion",
            desc: "Delete your account and all your Room reviews permanently at any time in one flow.",
          },
        ].map((card) => (
          <div
            key={card.title}
            className="rounded-2xl border border-white/10 bg-[#10131d] p-4 space-y-2"
          >
            <card.icon className="h-5 w-5 text-yellow-400" />
            <h2 className="text-sm font-extrabold text-white">{card.title}</h2>
            <p className="text-xs text-zinc-400 leading-relaxed">{card.desc}</p>
          </div>
        ))}
      </div>

      {/* Policy Sections */}
      <div className="space-y-6 rounded-2xl border border-white/10 bg-[#10131d] p-5 sm:p-8 text-sm text-zinc-300 leading-relaxed">
        <section className="space-y-2">
          <h2 className="text-lg font-extrabold text-white">
            1. Information We Collect
          </h2>
          <p>
            You can browse theCineMontage, read{" "}
            <strong className="text-white">The Founder&apos;s Cut</strong>, and
            read public reviews in{" "}
            <strong className="text-white">The Room</strong> as a guest without
            creating an account or sharing personal information.
          </p>
          <p>When you choose to create an account, we collect only:</p>
          <ul className="list-disc pl-5 space-y-1 text-zinc-300">
            <li>
              <strong className="text-white">Account Information:</strong> Your
              display name, email address, and a securely hashed password (we
              never store plain-text passwords).
            </li>
            <li>
              <strong className="text-white">
                User Reviews, Watchlist &amp; Alerts:
              </strong>{" "}
              The stepped scores (0–5) and optional written reviews you choose
              to publish in The Room, titles you save to your Watchlist, and
              upcoming titles you opt into for &ldquo;Notify Me&rdquo; alerts.
            </li>
            <li>
              <strong className="text-white">
                Session &amp; Push Notification Tokens:
              </strong>{" "}
              An essential authentication token strictly used to keep you signed
              in, and (only if you enable notifications on iOS or Android) a
              device push token (APNs / Firebase Cloud Messaging) solely to
              deliver alerts when an upcoming review goes live.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-extrabold text-white">
            2. Information We Do Not Collect
          </h2>
          <p>
            theCineMontage is built to be a clean, ad-free platform. We do{" "}
            <strong className="text-white">not</strong> collect advertising
            identifiers (IDFA or Android Advertising ID), sell or rent your
            personal information, serve third-party ads, or track your activity
            across other apps or websites.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-extrabold text-white">
            3. How We Use Your Information
          </h2>
          <ul className="list-disc pl-5 space-y-1 text-zinc-300">
            <li>
              To authenticate your sign-in across our web, iOS, and Android
              apps.
            </li>
            <li>
              To deliver optional &ldquo;Notify Me&rdquo; push notifications
              when a review you followed goes live.
            </li>
            <li>
              To display your display name, score, and review inside{" "}
              <strong className="text-white">The Room</strong> and compute
              community averages.
            </li>
            <li>
              To maintain platform security and prevent spam or abusive content.
            </li>
          </ul>
        </section>

        <section id="delete-account" className="space-y-2">
          <h2 className="text-lg font-extrabold text-white">
            4. Account Deletion &amp; Your Data Rights
          </h2>
          <p>
            You have complete control over your data. You can edit or delete any
            individual review directly on its movie or TV series page, or{" "}
            <strong className="text-white">
              permanently delete your entire account
            </strong>{" "}
            at any time from the website, our iOS app, or our Android app (go to{" "}
            <strong className="text-white">
              Account → Danger Zone → Delete Account
            </strong>
            ).
          </p>
          <p>
            When you delete your account, your user profile (name and email),
            hashed credentials, Watchlist, Notify Me subscriptions, push
            notification device tokens, and all reviews you submitted to The
            Room are permanently deleted from our database immediately with zero
            retention period—not merely deactivated.
          </p>
          <div className="pt-2">
            <Link
              href="/account#delete-account"
              className="inline-flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25 transition"
            >
              <Trash2 className="h-4 w-4" />
              Go to Account Settings &amp; Deletion
            </Link>
          </div>
        </section>

        <section id="content-licensing" className="space-y-2">
          <h2 className="text-lg font-extrabold text-white">
            5. Critic &amp; Member Content Ownership — Zero AI Training
          </h2>
          <ul className="list-disc pl-5 space-y-1.5 text-zinc-300">
            <li>
              <strong className="text-white">Full Ownership:</strong> Approved
              Critics, publications, and members retain 100% copyright and
              ownership of their reviews. For imported critic reviews, we display
              only a short pull-quote excerpt and verdict score alongside a
              standard, followed HTML link sending readers directly to the
              original publication — we never republish full articles.
            </li>
            <li>
              <strong className="text-white">Remove Anytime:</strong> You can
              edit or delete any individual review in one click, or delete your
              entire account and all imported verdicts permanently at any time
              with zero retention.
            </li>
            <li>
              <strong className="text-white">Zero AI Training:</strong> Imported
              critic reviews, excerpts, and member submissions are{" "}
              <strong className="text-white">never</strong> used to train,
              fine-tune, or feed AI/ML models, and are never sold or licensed to
              third-party AI datasets.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-extrabold text-white">
            6. Data Security &amp; Retention
          </h2>
          <p>
            Passwords are salted and hashed with bcrypt before storage, and
            session tokens are stored in secure HTTP-only cookies on Web, iOS
            Keychain on iOS, and Android Keystore (AES-GCM encrypted) on
            Android. All network traffic is encrypted in transit via HTTPS/TLS.
            We retain your account data only while your account remains active.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-extrabold text-white">
            7. Children&apos;s Privacy
          </h2>
          <p>
            theCineMontage is not directed toward children under 13, and we do
            not knowingly collect personal data from children under 13.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-extrabold text-white">8. Contact Us</h2>
          <p>
            If you have any questions about this Privacy Policy or data removal
            requests, contact us at:
          </p>
          <a
            href="mailto:parth.sarvan@icloud.com"
            className="inline-flex items-center gap-2 text-yellow-300 font-semibold hover:underline"
          >
            <Mail className="h-4 w-4" />
            parth.sarvan@icloud.com
          </a>
        </section>
      </div>
    </div>
  );
}
