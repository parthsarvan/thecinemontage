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
