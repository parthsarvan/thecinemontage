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
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
              {/* Row 1: Brand on Left, Nav Links & App Store Badge on Right */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="flex items-center gap-3">
                  <img
                    src="/logo.png"
                    alt="theCineMontage"
                    className="h-9 w-9 rounded-lg object-cover border border-yellow-400/35 shrink-0"
                  />
                  <div className="leading-tight">
                    <Link
                      href="/"
                      className="text-base font-extrabold tracking-tight text-white hover:text-yellow-300 transition"
                    >
                      the<span className="text-yellow-400">Cine</span>Montage
                    </Link>
                    <p className="text-xs text-zinc-400 mt-0.5">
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

                <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-xs font-medium text-zinc-400">
                  <Link
                    href="/why-cinemontage"
                    className="text-yellow-300 font-bold hover:text-yellow-200 transition whitespace-nowrap"
                  >
                    Why CineMontage
                  </Link>
                  <Link
                    href="/founder"
                    className="hover:text-white transition whitespace-nowrap"
                  >
                    The Founders
                  </Link>
                  <Link
                    href="/explore"
                    className="hover:text-white transition whitespace-nowrap"
                  >
                    Explore
                  </Link>
                  <Link
                    href="/account"
                    className="hover:text-white transition whitespace-nowrap"
                  >
                    Account &amp; Deletion
                  </Link>
                  <Link
                    href="/privacy"
                    className="hover:text-white transition whitespace-nowrap"
                  >
                    Privacy Policy
                  </Link>
                  <AppStoreBadge variant="default" />
                </div>
              </div>

              {/* Row 2: Uniform Bottom Metadata Strip */}
              <div className="border-t border-white/10 pt-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-500">
                <span>100% Ad-Free Movie &amp; TV Review Platform · Zero Trackers</span>
                <span>Metadata &amp; posters via TMDB</span>
              </div>
            </div>
          </footer>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
