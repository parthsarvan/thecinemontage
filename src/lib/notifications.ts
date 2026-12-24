import crypto from "crypto";
import http2 from "http2";
import { prisma } from "./prisma";

interface ApnsConfig {
  keyId: string;
  teamId: string;
  bundleId: string;
  privateKeyPem: string;
}

interface FcmConfig {
  projectId: string;
  clientEmail: string;
  privateKeyPem: string;
}

let cachedFcmAccessToken: { token: string; expiresAtMs: number } | null = null;

function getFcmConfig(): FcmConfig | null {
  const projectId = process.env.FCM_PROJECT_ID?.trim();
  const clientEmail = process.env.FCM_CLIENT_EMAIL?.trim();
  const rawKey = process.env.FCM_PRIVATE_KEY?.trim();

  if (!projectId || !clientEmail || !rawKey) return null;

  const privateKeyPem = rawKey.replace(/\\n/g, "\n");
  return { projectId, clientEmail, privateKeyPem };
}

async function getFcmAccessToken(cfg: FcmConfig): Promise<string | null> {
  if (
    cachedFcmAccessToken &&
    cachedFcmAccessToken.expiresAtMs > Date.now() + 60_000
  ) {
    return cachedFcmAccessToken.token;
  }

  try {
    const nowSec = Math.floor(Date.now() / 1000);
    const header = Buffer.from(
      JSON.stringify({ alg: "RS256", typ: "JWT" })
    ).toString("base64url");
    const claims = Buffer.from(
      JSON.stringify({
        iss: cfg.clientEmail,
        scope: "https://www.googleapis.com/auth/firebase.messaging",
        aud: "https://oauth2.googleapis.com/token",
        iat: nowSec,
        exp: nowSec + 3600,
      })
    ).toString("base64url");

    const signer = crypto.createSign("RSA-SHA256");
    signer.update(`${header}.${claims}`);
    signer.end();
    const signature = signer.sign(cfg.privateKeyPem).toString("base64url");
    const assertion = `${header}.${claims}.${signature}`;

    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
    });

    if (!res.ok) {
      console.error("FCM OAuth token exchange failed:", res.status);
      return null;
    }

    const data = (await res.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!data.access_token) return null;

    cachedFcmAccessToken = {
      token: data.access_token,
      expiresAtMs: Date.now() + ((data.expires_in ?? 3600) - 300) * 1000,
    };
    return data.access_token;
  } catch (err) {
    console.error("FCM OAuth signing error:", err);
    return null;
  }
}

async function sendFcmBatch(params: {
  tokens: Array<{ id: string; token: string }>;
  title: string;
  body: string;
  slug: string;
}): Promise<number> {
  const cfg = getFcmConfig();
  if (!cfg || params.tokens.length === 0) return 0;

  const accessToken = await getFcmAccessToken(cfg);
  if (!accessToken) return 0;

  const endpoint = `https://fcm.googleapis.com/v1/projects/${cfg.projectId}/messages:send`;
  let sentCount = 0;
  const staleTokenIds: string[] = [];

  await Promise.all(
    params.tokens.map(async (device) => {
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: {
              token: device.token,
              notification: {
                title: params.title,
                body: params.body,
              },
              data: {
                slug: params.slug,
                title: params.title,
                body: params.body,
              },
              android: {
                priority: "HIGH",
                notification: {
                  channel_id: "review_alerts",
                  color: "#F5C518",
                  sound: "default",
                },
              },
            },
          }),
        });

        if (res.ok) {
          sentCount += 1;
        } else if (res.status === 404 || res.status === 400) {
          const text = await res.text().catch(() => "");
          if (text.includes("UNREGISTERED") || text.includes("INVALID_ARGUMENT")) {
            staleTokenIds.push(device.id);
          }
        }
      } catch {
        // continue batch on transient error
      }
    })
  );

  if (staleTokenIds.length > 0) {
    await prisma.deviceToken
      .deleteMany({ where: { id: { in: staleTokenIds } } })
      .catch(() => {});
  }

  return sentCount;
}

function getApnsConfig(): ApnsConfig | null {
  const keyId = process.env.APNS_KEY_ID?.trim();
  const teamId = process.env.APNS_TEAM_ID?.trim();
  const bundleId = process.env.APNS_BUNDLE_ID?.trim() || "com.thecinemontage.ios";
  const rawKey = process.env.APNS_PRIVATE_KEY?.trim();

  if (!keyId || !teamId || !rawKey) return null;

  // Support single-line \n-escaped PEM in .env
  const privateKeyPem = rawKey.replace(/\\n/g, "\n");
  return { keyId, teamId, bundleId, privateKeyPem };
}

function createApnsJwt(cfg: ApnsConfig): string {
  const header = Buffer.from(
    JSON.stringify({ alg: "ES256", kid: cfg.keyId })
  ).toString("base64url");
  const claims = Buffer.from(
    JSON.stringify({ iss: cfg.teamId, iat: Math.floor(Date.now() / 1000) })
  ).toString("base64url");

  const signer = crypto.createSign("SHA256");
  signer.update(`${header}.${claims}`);
  signer.end();

  const signature = signer
    .sign({ key: cfg.privateKeyPem, dsaEncoding: "ieee-p1363" })
    .toString("base64url");

  return `${header}.${claims}.${signature}`;
}

async function sendApnsBatch(params: {
  tokens: Array<{ id: string; token: string; sandbox: boolean }>;
  title: string;
  body: string;
  slug: string;
}): Promise<number> {
  const cfg = getApnsConfig();
  if (!cfg || params.tokens.length === 0) return 0;

  let jwt: string;
  try {
    jwt = createApnsJwt(cfg);
  } catch (err) {
    console.error("APNs JWT signing error:", err);
    return 0;
  }

  const payload = JSON.stringify({
    aps: {
      alert: {
        title: params.title,
        body: params.body,
      },
      sound: "default",
    },
    slug: params.slug,
  });

  // Group by production vs sandbox host
  const groups = new Map<string, Array<{ id: string; token: string }>>();
  for (const item of params.tokens) {
    const host = item.sandbox
      ? "https://api.sandbox.push.apple.com"
      : "https://api.push.apple.com";
    const list = groups.get(host) ?? [];
    list.push({ id: item.id, token: item.token });
    groups.set(host, list);
  }

  let sentCount = 0;
  const staleTokenIds: string[] = [];

  for (const [host, list] of groups.entries()) {
    await new Promise<void>((resolve) => {
      const client = http2.connect(host);
      client.on("error", () => {
        client.close();
        resolve();
      });

      let remaining = list.length;
      if (remaining === 0) {
        client.close();
        resolve();
        return;
      }

      for (const device of list) {
        const req = client.request({
          ":method": "POST",
          ":path": `/3/device/${device.token}`,
          authorization: `bearer ${jwt}`,
          "apns-topic": cfg.bundleId,
          "apns-push-type": "alert",
          "apns-priority": "10",
          "content-type": "application/json",
        });

        let status = 0;
        req.on("response", (headers) => {
          status = Number(headers[":status"] ?? 0);
        });
        req.on("data", () => {});
        req.on("end", () => {
          if (status === 200) {
            sentCount += 1;
          } else if (status === 410 || status === 400) {
            staleTokenIds.push(device.id);
          }
          remaining -= 1;
          if (remaining === 0) {
            client.close();
            resolve();
          }
        });
        req.on("error", () => {
          remaining -= 1;
          if (remaining === 0) {
            client.close();
            resolve();
          }
        });
        req.end(payload);
      }
    });
  }

  if (staleTokenIds.length > 0) {
    await prisma.deviceToken
      .deleteMany({ where: { id: { in: staleTokenIds } } })
      .catch(() => {});
  }

  return sentCount;
}

/**
 * Fires when an Upcoming movie/TV series transitions to Released & Reviewed:
 * 1. Creates no-spoiler In-App Bell notifications for every user who tapped "Notify Me"
 * 2. Marks their UpcomingInterest as notified so they are never double-notified
 * 3. Sends native iOS APNs push alerts to their registered devices (when APNs key is configured)
 */
export async function dispatchReviewLiveNotifications(
  titleId: string
): Promise<{ notifiedUsers: number; pushSent: number }> {
  const title = await prisma.title.findUnique({
    where: { id: titleId },
    select: {
      id: true,
      slug: true,
      title: true,
      type: true,
      isUpcoming: true,
    },
  });

  if (!title || title.isUpcoming) {
    return { notifiedUsers: 0, pushSent: 0 };
  }

  const pendingInterests = await prisma.upcomingInterest.findMany({
    where: { titleId: title.id, notifiedAt: null },
    select: { id: true, userId: true },
  });

  if (pendingInterests.length === 0) {
    return { notifiedUsers: 0, pushSent: 0 };
  }

  // No-spoiler copy — drives curiosity & opens the app/site!
  const heading = `Verdict Ready: ${title.title}`;
  const message =
    title.type === "TV_SERIES"
      ? `The Founder's Cut for ${title.title} is live — 4K big-TV binge or skip? Tap to see the verdict.`
      : `The Founder's Cut for ${title.title} is live — IMAX, couch night, or hard pass? Tap to see the verdict.`;

  const now = new Date();
  const userIds = pendingInterests.map((i) => i.userId);

  await prisma.$transaction([
    prisma.notification.createMany({
      data: userIds.map((userId) => ({
        userId,
        titleId: title.id,
        type: "REVIEW_LIVE",
        heading,
        message,
        linkSlug: title.slug,
      })),
    }),
    prisma.upcomingInterest.updateMany({
      where: { id: { in: pendingInterests.map((i) => i.id) } },
      data: { notifiedAt: now },
    }),
  ]);

  // Native iOS APNs + Android FCM push (each runs silently if its credentials are configured)
  const [iosDevices, androidDevices] = await Promise.all([
    prisma.deviceToken.findMany({
      where: { userId: { in: userIds }, platform: "IOS" },
      select: { id: true, token: true, sandbox: true },
    }),
    prisma.deviceToken.findMany({
      where: { userId: { in: userIds }, platform: "ANDROID" },
      select: { id: true, token: true },
    }),
  ]);

  const [apnsSent, fcmSent] = await Promise.all([
    sendApnsBatch({
      tokens: iosDevices,
      title: heading,
      body: message,
      slug: title.slug,
    }),
    sendFcmBatch({
      tokens: androidDevices,
      title: heading,
      body: message,
      slug: title.slug,
    }),
  ]);

  return { notifiedUsers: userIds.length, pushSent: apnsSent + fcmSent };
}
