const RESEND_API_URL = "https://api.resend.com/emails";

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export interface SendVerificationEmailResult {
  delivered: boolean;
  devMode?: boolean;
  devPreviewCode?: string;
  error?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Sends a branded 6-digit verification code email via Resend
 * from `theCineMontage <noreply@thecinemontage.com>`.
 * In local development (when RESEND_API_KEY is not yet set), logs the
 * code cleanly to the server console so local testing works out of the box.
 */
export async function sendVerificationCodeEmail(params: {
  to: string;
  name: string;
  code: string;
}): Promise<SendVerificationEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.EMAIL_FROM?.trim() ||
    "theCineMontage <noreply@thecinemontage.com>";

  const spacedCode = `${params.code.slice(0, 3)} ${params.code.slice(3)}`;

  if (!apiKey) {
    if (process.env.NODE_ENV !== "production") {
      console.log(
        `\n[DEV EMAIL VERIFICATION] To: ${params.to} | Name: ${params.name} | 6-Digit Code: ${params.code}\n`
      );
      return {
        delivered: true,
        devMode: true,
        devPreviewCode: params.code,
      };
    }
    return {
      delivered: false,
      error: "Email delivery service (RESEND_API_KEY) is not configured yet.",
    };
  }

  const safeName = escapeHtml(params.name || "Movie Lover");
  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background-color:#08090d;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f5f7fa;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#08090d;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#10131d;border:1px solid #232838;border-radius:20px;overflow:hidden;">
            <tr>
              <td style="height:4px;background:linear-gradient(90deg,#f5c518,#f59e0b,#f5c518);"></td>
            </tr>
            <tr>
              <td style="padding:32px 28px;">
                <p style="margin:0 0 8px;font-size:12px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;color:#f5c518;">
                  theCineMontage
                </p>
                <h1 style="margin:0 0 14px;font-size:24px;line-height:1.25;font-weight:900;color:#ffffff;">
                  Verify your email address
                </h1>
                <p style="margin:0 0 24px;font-size:14px;line-height:1.65;color:#cbd5e1;">
                  Hi ${safeName}, enter this 6-digit code in your Account Settings to upgrade your account to a <strong style="color:#ffffff;">Verified Member</strong> and display your verified badge across The Room and your profile.
                </p>

                <div style="margin:0 0 24px;padding:20px;background-color:#08090d;border:1px solid #f5c51855;border-radius:14px;text-align:center;">
                  <div style="font-size:34px;font-weight:900;letter-spacing:0.22em;color:#f5c518;font-variant-numeric:tabular-nums;">
                    ${spacedCode}
                  </div>
                  <p style="margin:10px 0 0;font-size:12px;color:#94a3b8;">
                    This code expires in 15 minutes.
                  </p>
                </div>

                <p style="margin:0;font-size:12px;line-height:1.6;color:#64748b;">
                  Didn&apos;t request this verification code? You can safely ignore this email.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 28px;background-color:#0b0d14;border-top:1px solid #1e2433;font-size:11px;color:#64748b;text-align:center;">
                theCineMontage &bull; 100% Ad-Free Movie &amp; TV Reviews &bull; thecinemontage.com
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = `Hi ${params.name || "Movie Lover"},\n\nYour theCineMontage verification code is: ${params.code}\n\nEnter this 6-digit code in your Account Settings within 15 minutes to become a Verified Member.\n\nIf you didn't request this, you can safely ignore this email.\n— theCineMontage (https://thecinemontage.com)`;

  try {
    const res = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: `${params.code} is your theCineMontage verification code`,
        html,
        text,
      }),
      signal: AbortSignal.timeout(12000),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      console.error("Resend email error:", res.status, errBody.slice(0, 300));
      return {
        delivered: false,
        error: "Could not send verification email right now. Please try again in a minute.",
      };
    }

    return { delivered: true };
  } catch (err) {
    console.error("Resend network error:", err);
    return {
      delivered: false,
      error: "Network error while sending verification email. Please try again.",
    };
  }
}

/**
 * Sends a branded 6-digit password reset code email via Resend
 * from `theCineMontage <noreply@thecinemontage.com>`.
 */
export async function sendPasswordResetCodeEmail(params: {
  to: string;
  name: string;
  code: string;
}): Promise<SendVerificationEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.EMAIL_FROM?.trim() ||
    "theCineMontage <noreply@thecinemontage.com>";

  const spacedCode = `${params.code.slice(0, 3)} ${params.code.slice(3)}`;

  if (!apiKey) {
    if (process.env.NODE_ENV !== "production") {
      console.log(
        `\n[DEV PASSWORD RESET] To: ${params.to} | Name: ${params.name} | 6-Digit Reset Code: ${params.code}\n`
      );
      return {
        delivered: true,
        devMode: true,
        devPreviewCode: params.code,
      };
    }
    return {
      delivered: false,
      error: "Email delivery service (RESEND_API_KEY) is not configured yet.",
    };
  }

  const safeName = escapeHtml(params.name || "Movie Lover");
  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background-color:#08090d;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f5f7fa;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#08090d;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#10131d;border:1px solid #232838;border-radius:20px;overflow:hidden;">
            <tr>
              <td style="height:4px;background:linear-gradient(90deg,#f5c518,#f59e0b,#f5c518);"></td>
            </tr>
            <tr>
              <td style="padding:32px 28px;">
                <p style="margin:0 0 8px;font-size:12px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;color:#f5c518;">
                  theCineMontage
                </p>
                <h1 style="margin:0 0 14px;font-size:24px;line-height:1.25;font-weight:900;color:#ffffff;">
                  Reset your password
                </h1>
                <p style="margin:0 0 24px;font-size:14px;line-height:1.65;color:#cbd5e1;">
                  Hi ${safeName}, enter this 6-digit reset code on theCineMontage to choose a new password for your account.
                </p>

                <div style="margin:0 0 24px;padding:20px;background-color:#08090d;border:1px solid #f5c51855;border-radius:14px;text-align:center;">
                  <div style="font-size:34px;font-weight:900;letter-spacing:0.22em;color:#f5c518;font-variant-numeric:tabular-nums;">
                    ${spacedCode}
                  </div>
                  <p style="margin:10px 0 0;font-size:12px;color:#94a3b8;">
                    This code expires in 15 minutes.
                  </p>
                </div>

                <p style="margin:0;font-size:12px;line-height:1.6;color:#64748b;">
                  Didn&apos;t request a password reset? You can safely ignore this email &mdash; your password will stay unchanged.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 28px;background-color:#0b0d14;border-top:1px solid #1e2433;font-size:11px;color:#64748b;text-align:center;">
                theCineMontage &bull; 100% Ad-Free Movie &amp; TV Reviews &bull; thecinemontage.com
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = `Hi ${params.name || "Movie Lover"},\n\nYour theCineMontage password reset code is: ${params.code}\n\nEnter this 6-digit code within 15 minutes to set a new password.\n\nIf you didn't request this, you can safely ignore this email.\n— theCineMontage (https://thecinemontage.com)`;

  try {
    const res = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: `${params.code} is your theCineMontage password reset code`,
        html,
        text,
      }),
      signal: AbortSignal.timeout(12000),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      console.error("Resend password reset email error:", res.status, errBody.slice(0, 300));
      return {
        delivered: false,
        error: "Could not send password reset email right now. Please try again in a minute.",
      };
    }

    return { delivered: true };
  } catch (err) {
    console.error("Resend password reset network error:", err);
    return {
      delivered: false,
      error: "Network error while sending password reset email. Please try again.",
    };
  }
}

/**
 * Sends a notification email to the Founder when a Verified Member applies
 * to join theCineMontage Approved Critics Circle.
 */
export async function sendCriticApplicationNoticeToFounder(params: {
  applicantName: string;
  applicantEmail: string;
  publicationName: string;
  existingPlatforms: string | null;
  portfolioLinks: string;
  bio: string;
}): Promise<{ delivered: boolean }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.EMAIL_FROM?.trim() ||
    "theCineMontage <noreply@thecinemontage.com>";
  const founderEmail =
    process.env.FOUNDER_NOTIFICATION_EMAIL?.trim() || "parth.sarvan@icloud.com";

  if (!apiKey) {
    if (process.env.NODE_ENV !== "production") {
      console.log(
        `\n[DEV CRITIC APPLICATION EMAIL -> ${founderEmail}] Applicant: ${params.applicantName} (${params.applicantEmail}) | Outlet: ${params.publicationName} | Platforms: ${params.existingPlatforms ?? "-"} | Links: ${params.portfolioLinks}\n`
      );
      return { delivered: true };
    }
    return { delivered: false };
  }

  const linksHtml = params.portfolioLinks
    .split(/[\n,]+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => `<li style="margin:4px 0;">${escapeHtml(l)}</li>`)
    .join("");

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background-color:#08090d;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f5f7fa;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#08090d;padding:28px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#10131d;border:1px solid #232838;border-radius:18px;overflow:hidden;">
            <tr><td style="height:4px;background:linear-gradient(90deg,#a855f7,#f5c518);"></td></tr>
            <tr>
              <td style="padding:28px;">
                <p style="margin:0 0 6px;font-size:11px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;color:#c084fc;">
                  New Approved Critic Application
                </p>
                <h1 style="margin:0 0 16px;font-size:22px;font-weight:900;color:#ffffff;">
                  ${escapeHtml(params.applicantName)} applied as a Critic
                </h1>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:13px;color:#cbd5e1;line-height:1.6;">
                  <tr><td style="padding:4px 0;"><strong style="color:#ffffff;">Email:</strong> ${escapeHtml(params.applicantEmail)}</td></tr>
                  <tr><td style="padding:4px 0;"><strong style="color:#ffffff;">Outlet / Channel:</strong> ${escapeHtml(params.publicationName)}</td></tr>
                  ${params.existingPlatforms ? `<tr><td style="padding:4px 0;"><strong style="color:#ffffff;">Existing Critic Platforms:</strong> ${escapeHtml(params.existingPlatforms)}</td></tr>` : ""}
                </table>
                <div style="margin:16px 0;padding:14px;background-color:#08090d;border:1px solid #1e2433;border-radius:12px;">
                  <p style="margin:0 0 6px;font-size:11px;font-weight:800;text-transform:uppercase;color:#f5c518;">Portfolio &amp; Past Work</p>
                  <ul style="margin:0;padding-left:18px;font-size:12px;color:#93c5fd;">${linksHtml}</ul>
                </div>
                <div style="margin:0 0 20px;padding:14px;background-color:#08090d;border:1px solid #1e2433;border-radius:12px;">
                  <p style="margin:0 0 6px;font-size:11px;font-weight:800;text-transform:uppercase;color:#f5c518;">About &amp; Pitch</p>
                  <p style="margin:0;font-size:13px;color:#e2e8f0;line-height:1.6;">${escapeHtml(params.bio)}</p>
                </div>
                <a href="https://thecinemontage.com/admin" style="display:inline-block;padding:12px 22px;background-color:#f5c518;color:#000000;font-size:13px;font-weight:900;text-decoration:none;border-radius:10px;">
                  Review &amp; Approve in Admin Studio →
                </a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  try {
    const res = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [founderEmail],
        reply_to: params.applicantEmail,
        subject: `New Critic Application: ${params.applicantName} (${params.publicationName})`,
        html,
      }),
      signal: AbortSignal.timeout(12000),
    });
    return { delivered: res.ok };
  } catch {
    return { delivered: false };
  }
}

/**
 * Emails an applicant when the Founder approves or declines their Critic application.
 */
export async function sendCriticDecisionEmail(params: {
  to: string;
  name: string;
  publicationName: string;
  approved: boolean;
  adminNotes?: string | null;
}): Promise<{ delivered: boolean }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.EMAIL_FROM?.trim() ||
    "theCineMontage <noreply@thecinemontage.com>";

  if (!apiKey) {
    if (process.env.NODE_ENV !== "production") {
      console.log(
        `\n[DEV CRITIC DECISION EMAIL -> ${params.to}] Approved=${params.approved} | Outlet=${params.publicationName}\n`
      );
      return { delivered: true };
    }
    return { delivered: false };
  }

  const safeName = escapeHtml(params.name || "Reviewer");
  const safeOutlet = escapeHtml(params.publicationName);
  const subject = params.approved
    ? "Welcome to theCineMontage Approved Critics!"
    : "Update on your theCineMontage Critic Application";

  const html = params.approved
    ? `<!doctype html>
<html>
  <body style="margin:0;padding:0;background-color:#08090d;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f5f7fa;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#08090d;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#10131d;border:1px solid #232838;border-radius:20px;overflow:hidden;">
            <tr><td style="height:4px;background:linear-gradient(90deg,#a855f7,#f5c518);"></td></tr>
            <tr>
              <td style="padding:32px 28px;">
                <p style="margin:0 0 8px;font-size:12px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;color:#c084fc;">
                  theCineMontage Critics Circle
                </p>
                <h1 style="margin:0 0 14px;font-size:24px;font-weight:900;color:#ffffff;">
                  Congratulations, ${safeName}! You&apos;re an Approved Critic.
                </h1>
                <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#cbd5e1;">
                  Your Critic application for <strong style="color:#ffffff;">${safeOutlet}</strong> has been approved by The Sarvan Brothers. Your reviews now count directly toward the official <strong style="color:#c084fc;">Critics Score</strong> on every movie and TV series, and your <strong style="color:#f5c518;">Approved Critic</strong> badge is live across your profile and reviews!
                </p>
                ${params.adminNotes ? `<p style="margin:0 0 20px;padding:12px 14px;background:#08090d;border-left:3px solid #f5c518;border-radius:8px;font-size:13px;color:#e2e8f0;">${escapeHtml(params.adminNotes)}</p>` : ""}
                <a href="https://thecinemontage.com" style="display:inline-block;padding:12px 22px;background-color:#f5c518;color:#000000;font-size:13px;font-weight:900;text-decoration:none;border-radius:10px;">
                  Start Reviewing as a Critic →
                </a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`
    : `<!doctype html>
<html>
  <body style="margin:0;padding:0;background-color:#08090d;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f5f7fa;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#08090d;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#10131d;border:1px solid #232838;border-radius:20px;overflow:hidden;">
            <tr><td style="height:4px;background:#374151;"></td></tr>
            <tr>
              <td style="padding:32px 28px;">
                <p style="margin:0 0 8px;font-size:12px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;color:#f5c518;">
                  theCineMontage
                </p>
                <h1 style="margin:0 0 14px;font-size:22px;font-weight:900;color:#ffffff;">
                  Update on your Critic application
                </h1>
                <p style="margin:0 0 16px;font-size:14px;line-height:1.65;color:#cbd5e1;">
                  Hi ${safeName}, thank you for applying to theCineMontage Critics Circle. We weren&apos;t able to approve your application for <strong>${safeOutlet}</strong> at this time — you still have full access as a Verified Member in The Room, and you&apos;re welcome to re-apply anytime with updated portfolio links.
                </p>
                ${params.adminNotes ? `<p style="margin:0 0 16px;padding:12px 14px;background:#08090d;border-left:3px solid #64748b;border-radius:8px;font-size:13px;color:#cbd5e1;">Note: ${escapeHtml(params.adminNotes)}</p>` : ""}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  try {
    const res = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject,
        html,
      }),
      signal: AbortSignal.timeout(12000),
    });
    return { delivered: res.ok };
  } catch {
    return { delivered: false };
  }
}

/**
 * Notifies the Founder via Resend when an Approved Critic submits updated
 * profile links for ownership verification before going live.
 */
export async function sendCriticLinksPendingEmailToFounder(params: {
  criticName: string;
  criticEmail: string;
  publication: string | null;
  requestedLinks: string[];
}): Promise<{ delivered: boolean }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.EMAIL_FROM?.trim() ||
    "theCineMontage <noreply@thecinemontage.com>";
  const founderEmail =
    process.env.FOUNDER_NOTIFICATION_EMAIL?.trim() || "parth.sarvan@icloud.com";

  if (!apiKey) {
    if (process.env.NODE_ENV !== "production") {
      console.log(
        `\n[DEV CRITIC LINKS REQUEST -> ${founderEmail}] Critic: ${params.criticName} (${params.criticEmail}) | Links: ${params.requestedLinks.join(", ")}\n`
      );
      return { delivered: true };
    }
    return { delivered: false };
  }

  const safeName = escapeHtml(params.criticName);
  const safeOutlet = escapeHtml(params.publication || "Approved Critic");
  const linksHtml = params.requestedLinks
    .map(
      (url) =>
        `<li style="margin:4px 0;"><a href="${escapeHtml(url)}" style="color:#38bdf8;text-decoration:underline;">${escapeHtml(url)}</a></li>`
    )
    .join("");

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background-color:#08090d;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f5f7fa;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#08090d;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#10131d;border:1px solid #232838;border-radius:20px;overflow:hidden;">
            <tr><td style="height:4px;background:linear-gradient(90deg,#a855f7,#f5c518);"></td></tr>
            <tr>
              <td style="padding:28px;">
                <p style="margin:0 0 8px;font-size:11px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;color:#f5c518;">
                  Critic Profile Links Verification
                </p>
                <h1 style="margin:0 0 12px;font-size:20px;font-weight:900;color:#ffffff;">
                  ${safeName} (${safeOutlet}) requested profile links
                </h1>
                <p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#cbd5e1;">
                  Review and verify these links belong to ${safeName}, then approve or decline them in Admin Studio:
                </p>
                <ul style="margin:0 0 20px;padding:12px 18px;background:#08090d;border:1px solid #1e2433;border-radius:12px;font-size:13px;">
                  ${linksHtml || "<li style='color:#94a3b8;'>Clear all public links</li>"}
                </ul>
                <a href="https://thecinemontage.com/admin" style="display:inline-block;padding:11px 20px;background-color:#f5c518;color:#000000;font-size:13px;font-weight:900;text-decoration:none;border-radius:10px;">
                  Review in Admin Studio →
                </a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  try {
    const res = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [founderEmail],
        reply_to: params.criticEmail,
        subject: `Critic Profile Links Pending Approval: ${params.criticName}`,
        html,
      }),
      signal: AbortSignal.timeout(12000),
    });
    return { delivered: res.ok };
  } catch {
    return { delivered: false };
  }
}
