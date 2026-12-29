import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";
import { ThemeProvider } from "@/components/ThemeProvider";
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
    "Clean, ad-free Movie & TV reviews featuring The Founder's Cut, Approved Critics, and The Room on theCineMontage's signature 0–5 stepped scale.",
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
      "Honest, ad-free Movie & TV Series verdicts featuring The Founder's Cut, Approved Critics, and The Room — IMAX, Dolby, 4K big-TV, couch night, or hard pass.",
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
        "Ad-free Movie & TV Series review platform featuring The Founder's Cut, Approved Critics, and The Room.",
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
    <html lang="en" className="dark" data-theme="dark" suppressHydrationWarning>
      <body className="bg-[#08090d] text-zinc-100 antialiased selection:bg-yellow-400/30 selection:text-yellow-100">
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("tcm_theme");if(t==="light"){document.documentElement.dataset.theme="light";document.documentElement.classList.remove("dark");}}catch(e){}})();`,
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(SITE_JSON_LD).replace(/</g, "\\u003c"),
          }}
        />
        <ThemeProvider>
          <AuthProvider>
            <Navbar />
            <main className="min-h-screen">{children}</main>
          <footer className="border-t border-white/10 bg-[#06070a] py-10 mt-16">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
              {/* Row 1: Balanced Brand + App Store on Left, Organized 2-Column Links on Right */}
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-8">
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <img
                      src="/logo.png"
                      alt="theCineMontage"
                      className="h-9 w-9 rounded-lg object-cover border border-yellow-400/35 shrink-0"
                    />
                    <div className="leading-tight">
                      <Link
                        href="/"
                        className="text-base font-extrabold tracking-tight text-white hover:text-yellow-300 transition whitespace-nowrap"
                      >
                        the<span className="text-yellow-400">Cine</span>Montage
                      </Link>
                      <p className="text-xs text-zinc-400 mt-0.5 whitespace-nowrap">
                        Created by{" "}
                        <Link
                          href="/founder"
                          className="font-semibold text-zinc-200 hover:text-yellow-400 transition"
                        >
                          The Sarvan Brothers
                        </Link>
                      </p>
                    </div>
                  </div>

                  <div>
                    <AppStoreBadge variant="default" />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-10 gap-y-6 text-xs">
                  <div className="space-y-2.5">
                    <p className="text-[10px] font-extrabold uppercase tracking-widest text-zinc-500">
                      Platform
                    </p>
                    <ul className="space-y-2 text-zinc-400 font-medium">
                      <li>
                        <Link href="/movies" className="hover:text-white transition">
                          Movies
                        </Link>
                      </li>
                      <li>
                        <Link href="/series" className="hover:text-white transition">
                          TV Series
                        </Link>
                      </li>
                      <li>
                        <Link href="/explore" className="hover:text-white transition">
                          Explore All
                        </Link>
                      </li>
                      <li>
                        <Link
                          href="/why-cinemontage"
                          className="text-yellow-300 font-bold hover:text-yellow-200 transition"
                        >
                          Why CineMontage
                        </Link>
                      </li>
                    </ul>
                  </div>

                  <div className="space-y-2.5">
                    <p className="text-[10px] font-extrabold uppercase tracking-widest text-zinc-500">
                      Critics &amp; Team
                    </p>
                    <ul className="space-y-2 text-zinc-400 font-medium">
                      <li>
                        <Link
                          href="/critics"
                          className="text-purple-300 font-bold hover:text-purple-200 transition"
                        >
                          Approved Critics
                        </Link>
                      </li>
                      <li>
                        <Link
                          href="/critics/code-of-conduct"
                          className="hover:text-white transition"
                        >
                          Critics Code of Conduct
                        </Link>
                      </li>
                      <li>
                        <Link href="/founder" className="hover:text-white transition">
                          The Founders
                        </Link>
                      </li>
                    </ul>
                  </div>

                  <div className="space-y-2.5">
                    <p className="text-[10px] font-extrabold uppercase tracking-widest text-zinc-500">
                      Member
                    </p>
                    <ul className="space-y-2 text-zinc-400 font-medium">
                      <li>
                        <Link href="/account" className="hover:text-white transition">
                          Account &amp; Deletion
                        </Link>
                      </li>
                      <li>
                        <Link href="/wrapped" className="hover:text-white transition">
                          Diary &amp; Wrapped
                        </Link>
                      </li>
                      <li>
                        <Link href="/privacy" className="hover:text-white transition">
                          Privacy Policy
                        </Link>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>

              {/* Row 2: Uniform Bottom Metadata Strip */}
              <div className="border-t border-white/10 pt-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-500 text-center sm:text-left">
                <span>100% Ad-Free Movie &amp; TV Review Platform · Zero Trackers</span>
                <span>
                  Catalog metadata, posters &amp; streaming info via TMDB, JustWatch, OMDb &amp; MDBList · Uses the TMDB API (not endorsed or certified by TMDB)
                </span>
              </div>
            </div>
          </footer>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
