import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";
import { Navbar } from "@/components/Navbar";
import {
  APP_STORE_ID,
  APP_STORE_URL,
  AppStoreBadge,
} from "@/components/AppStoreBadge";

const SITE_URL = "https://thecinemontage.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "theCineMontage",
  title: "theCineMontage — Ad-Free Movie & TV Review Platform",
  description:
    "Clean, ad-free Movie & TV reviews featuring The Founder's Cut and The Room on theCineMontage's signature 0–5 stepped scale.",
  alternates: {
    canonical: "/",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/favicon-48.png", type: "image/png", sizes: "48x48" },
      { url: "/favicon-96.png", type: "image/png", sizes: "96x96" },
      { url: "/favicon-192.png", type: "image/png", sizes: "192x192" },
    ],
    shortcut: "/favicon.ico",
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    siteName: "theCineMontage",
    type: "website",
    url: SITE_URL,
    title: "theCineMontage — Ad-Free Movie & TV Review Platform",
    description:
      "Honest, ad-free Movie & TV Series verdicts featuring The Founder's Cut and The Room — IMAX, Dolby, 4K big-TV, couch night, or hard pass.",
    images: [{ url: "/logo.png", width: 512, height: 512, alt: "theCineMontage" }],
  },
  itunes: {
    appId: APP_STORE_ID,
  },
};

const SITE_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: "theCineMontage",
      description:
        "Ad-free Movie & TV Series review platform featuring The Founder's Cut and The Room.",
      potentialAction: {
        "@type": "SearchAction",
        target: `${SITE_URL}/explore?q={search_term_string}`,
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "theCineMontage",
      url: SITE_URL,
      logo: `${SITE_URL}/logo.png`,
      founder: {
        "@type": "Organization",
        name: "The Sarvan Brothers",
        url: `${SITE_URL}/founder`,
      },
      sameAs: [APP_STORE_URL],
    },
  ],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#08090d",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="bg-[#08090d] text-zinc-100 antialiased selection:bg-yellow-400/30 selection:text-yellow-100">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(SITE_JSON_LD).replace(/</g, "\\u003c"),
          }}
        />
        <AuthProvider>
          <Navbar />
          <main className="min-h-screen">{children}</main>
          <footer className="border-t border-white/10 bg-[#06070a] py-10 mt-16">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-5 text-sm text-zinc-500">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                <img
                  src="/logo.png"
                  alt="theCineMontage"
                  className="h-7 w-7 rounded-md object-cover border border-yellow-400/30"
                />
                <span className="font-semibold text-zinc-300 tracking-tight">
                  theCineMontage
                </span>
                <span className="text-zinc-600">•</span>
                <span className="text-xs sm:text-sm text-zinc-400">
                  Created by{" "}
                  <Link
                    href="/founder"
                    className="font-semibold text-zinc-200 hover:text-yellow-400 transition"
                  >
                    The Sarvan Brothers
                  </Link>
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3 text-xs text-zinc-400">
                <AppStoreBadge variant="default" />
                <Link
                  href="/why-cinemontage"
                  className="text-yellow-300 font-semibold hover:text-yellow-200 transition"
                >
                  Why CineMontage
                </Link>
                <Link href="/founder" className="hover:text-white transition">
                  The Founders
                </Link>
                <Link href="/explore" className="hover:text-white transition">
                  Explore
                </Link>
                <Link href="/account" className="hover:text-white transition">
                  Account &amp; Deletion
                </Link>
                <Link href="/privacy" className="hover:text-white transition">
                  Privacy Policy
                </Link>
                <span className="text-zinc-600">•</span>
                <span className="text-zinc-500">
                  Metadata &amp; posters via TMDB
                </span>
              </div>
            </div>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
