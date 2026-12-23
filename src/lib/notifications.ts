import crypto from "crypto";
import http2 from "http2";
import { prisma } from "./prisma";

interface ApnsConfig {
  keyId: string;
  teamId: string;
  bundleId: string;
  privateKeyPem: string;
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

  // Native iOS APNs push (runs silently if APNs keys are configured)
  const devices = await prisma.deviceToken.findMany({
    where: { userId: { in: userIds }, platform: "IOS" },
    select: { id: true, token: true, sandbox: true },
  });

  const pushSent = await sendApnsBatch({
    tokens: devices,
    title: heading,
    body: message,
    slug: title.slug,
  });

  return { notifiedUsers: userIds.length, pushSent };
}
