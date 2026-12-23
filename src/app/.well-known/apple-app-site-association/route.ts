import { NextResponse } from "next/server";

export const dynamic = "force-static";

const AASA_PAYLOAD = {
  applinks: {
    apps: [],
    details: [
      {
        appIDs: ["QRFY244D7V.com.thecinemontage.ios"],
        components: [
          {
            "/": "/title/*",
            comment: "Open movie & TV series reviews directly in theCineMontage iOS app",
          },
          {
            "/": "/movies",
            comment: "Open Movies catalog in app",
          },
          {
            "/": "/series",
            comment: "Open TV Series catalog in app",
          },
          {
            "/": "/explore",
            comment: "Open Explore catalog in app",
          },
          {
            "/": "/founder",
            comment: "Open Founder story in app",
          },
        ],
      },
    ],
  },
};

export async function GET() {
  return NextResponse.json(AASA_PAYLOAD, {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
