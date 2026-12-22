# Publishing theCineMontage to the Apple App Store

Everything in `iOS/theCineMontage.xcodeproj` is pre-flight checked for Apple App Review:
- Universal **iPhone + iPad + iPhone Duo** support (`TARGETED_DEVICE_FAMILY = 1,2`)
- `PrivacyInfo.xcprivacy` Privacy Manifest bundled
- `ITSAppUsesNonExemptEncryption = false` set in `Info.plist`
- `1024×1024` opaque PNG App Icon (`hasAlpha: no`)
- In-app Account Creation & **Permanent Account Deletion** (Guideline 5.1.1(v))
- In-app **Report Review** option in *The Room* (Guideline 1.2)
- Verified **Release `iphoneos` ARM64** build

---

## Step 1 — Create the App Record in App Store Connect
1. Go to https://appstoreconnect.apple.com → **Apps** → **`+` → New App**.
2. Fill in:
   - **Platforms:** iOS
   - **Name:** `theCineMontage`
   - **Primary Language:** English (U.S.)
   - **Bundle ID:** `com.thecinemontage.ios` *(register this App ID first in https://developer.apple.com/account/resources/identifiers if not yet listed)*
   - **SKU:** `thecinemontage-ios-001`
   - **User Access:** Full Access

---

## Step 2 — Archive & Upload from Xcode (4 Clicks)
1. Open `iOS/theCineMontage.xcodeproj` in Xcode.
2. Click the blue **theCineMontage** project in the left sidebar → **theCineMontage** target → **Signing & Capabilities**:
   - Check **Automatically manage signing**.
   - Select your **Apple Developer Team**.
   - Confirm Bundle Identifier is `com.thecinemontage.ios` (must match Step 1).
3. In the top toolbar destination picker, change the destination to **Any iOS Device (arm64)**.
4. Menu bar → **Product → Archive**.
5. When Organizer opens, click **Distribute App → App Store Connect → Upload** (keep defaults and click **Upload**).
6. Wait ~5–10 minutes for Apple to process the build—it will appear in **App Store Connect → TestFlight** and become selectable under your **1.0.0** submission.

---

## Step 3 — Ready-to-Paste App Store Listing Copy

- **App Name:** `theCineMontage`
- **Subtitle (30 chars max):** `Ad-Free Movie & TV Verdicts`
- **Category:** Entertainment *(Secondary: Lifestyle or Reference)*
- **Price:** Free
- **Age Rating:** `12+` *(Infrequent/Mild Mature/Suggestive Themes & User-Generated Content via movie synopses & public reviews)*

**Promotional Text:**
> Zero ads. Two honest perspectives. Know whether a movie deserves IMAX, a big TV binge, couch night, or a hard pass—in seconds.

**Description:**
> theCineMontage is a clean, 100% ad-free Movie and TV Series review platform built for people who love cinema—not pop-ups and clutter.
>
> Every title pairs two honest perspectives on our signature 0–5 stepped scale:
> • THE FOUNDER'S CUT — A curated score translated into a clear, real-world watch verdict: from "Go All Out — IMAX, Dolby, 3D or 4DX Only" and "Drop Everything — Binge in 4K on Your Biggest TV" to couch-night picks and hard passes.
> • THE ROOM — Rate and review releases alongside fellow movie and TV fans on the exact same 21-point stepped scale.
>
> Key Features:
> • Ad-Free Cinema Design — Sleek dark interface with Liquid Glass polish for iPhone, iPhone Duo, and iPad.
> • Real Latest Releases — Dedicated Home, Movies, and TV Series feeds ranked by real release dates and star tiers.
> • Power Explore & Filters — Filter by Genre, Original Language, Release Year, Watch Verdict, and Cast.
> • Full Title Details — Top Billed Cast with headshots & roles, box office Budget & Revenue, and More Like This recommendations.
> • Personal Watchlist — Save movies and series for your next watch night.
> • No-Spoiler Sharing — Share review links with friends without spoiling the score.
> • Privacy First — Browse freely as a guest, zero ad trackers, and permanent in-app account deletion anytime.

**Keywords (100 chars max):**
`movie reviews,tv series,cinema,imax,watchlist,ratings,film,popcorn,bollywood,hollywood,streaming`

**URLs:**
- **Support URL:** `https://thecinemontage.com/founder`
- **Marketing URL:** `https://thecinemontage.com`
- **Privacy Policy URL:** `https://thecinemontage.com/privacy`

---

## Step 4 — App Privacy Questionnaire (App Store Connect)
Select **"Yes, we collect data from this app"** and match `PrivacyInfo.xcprivacy`:
- **Contact Info:**
  - `Name` → App Functionality, Linked to User, **NOT** used for tracking
  - `Email Address` → App Functionality, Linked to User, **NOT** used for tracking
- **User Content:**
  - `Other User Content` (reviews & watchlist) → App Functionality, Linked to User, **NOT** used for tracking
- **Tracking:** **No** (zero ad networks, zero IDFA)

---

## Step 5 — App Review Notes (Paste into App Store Connect → App Review Information)
- **Sign-in required:** Check **Yes** (or provide a demo member account so Apple's reviewer can test *The Room*, *Watchlist*, and *Account Deletion*):
  - **Demo Account:** Create a fresh test member account on `https://thecinemontage.com` (e.g. `reviewer@thecinemontage.com`) and enter its email/password in App Review Information. *(Do NOT share your Founder Admin credentials with App Review!)*
- **Notes for Reviewer:**
  > Guests can browse the entire Movies, TV Series, and Explore catalog and read all reviews without signing in. Sign in with the demo account (or create a new free account) to post/edit ratings in The Room, manage Watchlist, and test permanent in-app Account Deletion under the Account tab. Users can also report offensive reviews via the "..." menu on any review card.

---

## Step 6 — Screenshots Needed (Take Directly from Xcode Simulator!)
In Simulator, press **`⌘S`** to capture crisp PNG screenshots for:
- **6.9" iPhone** (iPhone 18 Pro Max / 16 Pro Max): Home Hero, Movie Detail (Founder's Cut + Cast), Explore Filters, The Room Stepped Picker
- **13" iPad Pro** (since the app supports iPad!): Home Hero + Detail Page with side-by-side Cast & Facts
