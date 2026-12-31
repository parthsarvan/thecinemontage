import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";
import { ThemeProvider } from "@/components/ThemeProvider";
import { Navbar } from "@/components/Navbar";
import { PageViewBeacon } from "@/components/PageViewBeacon";
import {
  APP_STORE_ID,
  APP_STORE_URL,
  AppStoreBadge,
} from "@/components/AppStoreBadge";

const SITE_URL = "https://thecinemontage.com";

const SOCIAL_LINKS = [
  {
    name: "X",
    label: "Follow theCineMontage on X",
    href: "https://x.com/thecinemontage",
  },
  {
    name: "Bluesky",
    label: "Follow theCineMontage on Bluesky",
    href: "https://bsky.app/profile/thecinemontage.com",
  },
  {
    name: "Instagram",
    label: "Follow theCineMontage on Instagram",
    href: "https://www.instagram.com/thecinemontage",
  },
  {
    name: "Threads",
    label: "Follow theCineMontage on Threads",
    href: "https://www.threads.com/@thecinemontage",
  },
  {
    name: "Facebook",
    label: "Follow theCineMontage on Facebook",
    href: "https://www.facebook.com/theCineMontage",
  },
] as const;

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
  twitter: {
    card: "summary_large_image",
    site: "@thecinemontage",
    creator: "@thecinemontage",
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
      sameAs: [
        APP_STORE_URL,
        ...SOCIAL_LINKS.map((s) => s.href),
      ],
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
            <PageViewBeacon />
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

                  {/* Official Social Channels */}
                  <div className="space-y-2 pt-0.5">
                    <p className="text-[10px] font-extrabold uppercase tracking-widest text-zinc-500">
                      Follow Us
                    </p>
                    <div className="flex items-center gap-2">
                      {SOCIAL_LINKS.map((social) => (
                        <a
                          key={social.name}
                          href={social.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={social.label}
                          title={social.name}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-zinc-400 hover:border-yellow-400/45 hover:bg-yellow-400/10 hover:text-yellow-300 transition"
                        >
                          {social.name === "X" && (
                            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                            </svg>
                          )}
                          {social.name === "Bluesky" && (
                            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                              <path d="M12 10.8c-1.087-2.114-4.046-6.053-6.798-7.995C2.566.944 1.561 1.266.902 1.565.139 1.908 0 3.08 0 3.768c0 .69.378 5.65.624 6.479.815 2.736 3.713 3.66 6.383 3.364.136-.02.275-.039.415-.056-.138.022-.276.04-.415.056-3.912.58-7.387 2.005-2.83 7.078 5.013 5.19 6.87-1.113 7.823-4.308.953 3.195 2.05 9.271 7.733 4.308 4.267-4.308 1.172-6.498-2.74-7.078a8.741 8.741 0 0 1-.415-.056c.14.017.279.036.415.056 2.67.297 5.568-.628 6.383-3.364.246-.828.624-5.79.624-6.478 0-.69-.139-1.861-.902-2.206-.659-.298-1.664-.62-4.3 1.24C16.046 4.748 13.087 8.687 12 10.8Z" />
                            </svg>
                          )}
                          {social.name === "Instagram" && (
                            <svg
                              viewBox="0 0 24 24"
                              className="h-4 w-4"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                              <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                              <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                            </svg>
                          )}
                          {social.name === "Threads" && (
                            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                              <path d="M12.186 24h-.007c-3.581-.024-6.334-1.205-8.184-3.509C2.35 18.44 1.5 15.586 1.472 12.01v-.017c.03-3.579.879-6.43 2.525-8.482C5.845 1.205 8.6.024 12.18 0h.014c2.746.02 5.043.725 6.826 2.098 1.677 1.29 2.858 3.13 3.509 5.467l-2.04.569c-1.104-3.96-3.898-5.984-8.304-6.015-2.91.022-5.11.936-6.54 2.717C4.307 6.504 3.616 8.914 3.589 12c.027 3.086.718 5.496 2.057 7.164 1.43 1.783 3.631 2.698 6.54 2.717 2.623-.02 4.358-.631 5.8-2.045 1.647-1.613 1.618-3.593 1.09-4.798-.31-.71-.873-1.3-1.634-1.75-.192 1.352-.622 2.446-1.284 3.272-.886 1.102-2.14 1.704-3.73 1.79-1.202.065-2.361-.218-3.259-.801-1.063-.689-1.685-1.74-1.752-2.964-.065-1.19.408-2.285 1.33-3.082.88-.76 2.119-1.207 3.583-1.291a13.853 13.853 0 0 1 3.02.142c-.126-.742-.375-1.332-.75-1.757-.513-.586-1.308-.883-2.359-.89h-.029c-.844 0-1.992.232-2.721 1.32L7.734 7.847c.98-1.454 2.568-2.256 4.478-2.256h.044c3.194.02 5.097 1.975 5.287 5.388.108.046.216.094.321.142 1.49.7 2.58 1.761 3.154 3.07.797 1.82.871 4.79-1.548 7.158-1.85 1.81-4.094 2.628-7.277 2.65Zm1.003-11.69c-.242 0-.487.007-.739.021-1.836.103-2.98.946-2.916 2.143.067 1.256 1.452 1.839 2.784 1.767 1.224-.065 2.818-.543 3.086-3.71a10.5 10.5 0 0 0-2.215-.221z" />
                            </svg>
                          )}
                          {social.name === "Facebook" && (
                            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                              <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5Z" />
                            </svg>
                          )}
                        </a>
                      ))}
                    </div>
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
                      <li>
                        <Link
                          href="/methodology"
                          className="hover:text-white transition"
                        >
                          Methodology &amp; Charter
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
                          href="/for-critics"
                          className="hover:text-white transition"
                        >
                          For Critics (60s Claim)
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
