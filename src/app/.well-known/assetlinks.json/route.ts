import { NextResponse } from "next/server";

export const dynamic = "force-static";

const ASSET_LINKS_PAYLOAD = [
  {
    relation: ["delegate_permission/common.handle_all_urls"],
    target: {
      namespace: "android_app",
      package_name: "com.thecinemontage.android",
      sha256_cert_fingerprints: [
        // Google Play App Signing (Classical key)
        "14:51:DE:3F:9E:B5:93:3E:8F:9D:4A:43:76:B7:EB:69:C1:DB:5B:CA:DA:F5:AD:4D:FF:1D:93:44:7A:0F:52:6E",
        // Google Play App Signing (Post-quantum cryptography key)
        "6D:52:CA:2C:CD:50:81:72:BC:2D:D2:77:51:95:C1:B6:D2:36:73:9B:7A:E8:1F:41:44:77:8B:60:DC:67:0A:F7",
      ],
    },
  },
];

export async function GET() {
  return NextResponse.json(ASSET_LINKS_PAYLOAD, {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
