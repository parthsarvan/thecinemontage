import dns from "node:dns/promises";

const EMAIL_SYNTAX_REGEX =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

const COMMON_TYPO_DOMAINS: Record<string, string> = {
  "gamil.com": "gmail.com",
  "gmial.com": "gmail.com",
  "gmal.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gnail.com": "gmail.com",
  "gamil.co": "gmail.com",
  "gmail.con": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.cm": "gmail.com",
  "gmail.om": "gmail.com",
  "yaho.com": "yahoo.com",
  "yahooo.com": "yahoo.com",
  "yhoo.com": "yahoo.com",
  "yahoo.con": "yahoo.com",
  "hotmial.com": "hotmail.com",
  "hotmal.com": "hotmail.com",
  "hotmai.com": "hotmail.com",
  "hotmail.con": "hotmail.com",
  "outlok.com": "outlook.com",
  "outllok.com": "outlook.com",
  "outlook.con": "outlook.com",
  "iclod.com": "icloud.com",
  "icoud.com": "icloud.com",
  "iclould.com": "icloud.com",
  "icloud.con": "icloud.com",
  "protonmial.com": "protonmail.com",
  "protonmal.com": "protonmail.com",
};

const DISPOSABLE_OR_FAKE_DOMAINS = new Set<string>([
  // Placeholder / test domains
  "example.com",
  "example.org",
  "example.net",
  "test.com",
  "test.org",
  "fake.com",
  "invalid.com",
  "localhost",
  "localhost.localdomain",
  "asdf.com",
  "qwerty.com",
  "none.com",
  "noemail.com",
  // Major disposable / burner inbox services
  "mailinator.com",
  "mailinator.net",
  "mailinator.org",
  "mailinator2.com",
  "10minutemail.com",
  "10minutemail.net",
  "10minutemail.org",
  "10minmail.com",
  "guerrillamail.com",
  "guerrillamail.net",
  "guerrillamail.org",
  "guerrillamail.biz",
  "guerrillamail.de",
  "guerrillamailblock.com",
  "sharklasers.com",
  "grr.la",
  "pokemail.net",
  "spam4.me",
  "tempmail.com",
  "temp-mail.org",
  "temp-mail.io",
  "tempmail.net",
  "tempmailo.com",
  "tempr.email",
  "mytemp.email",
  "yopmail.com",
  "yopmail.fr",
  "yopmail.net",
  "cool.fr.nf",
  "jetable.fr.nf",
  "jetable.org",
  "trashmail.com",
  "trashmail.net",
  "trashmail.org",
  "trashmail.me",
  "trashmail.de",
  "getnada.com",
  "nada.email",
  "dispostable.com",
  "maildrop.cc",
  "mohmal.com",
  "burnermail.io",
  "fakeinbox.com",
  "fakemail.net",
  "emailfake.com",
  "mailnesia.com",
  "throwawaymail.com",
  "throwaway.email",
  "spamgourmet.com",
  "emailondeck.com",
  "mintemail.com",
  "mailcatch.com",
  "inboxbear.com",
  "dropmail.me",
  "harakirimail.com",
  "crazymailing.com",
  "instant-mail.de",
  "moakt.com",
  "moakt.ws",
  "anonbox.net",
  "bccto.me",
  "chacuo.net",
  "0-mail.com",
  "armyspy.com",
  "cuvox.de",
  "dayrep.com",
  "einrot.com",
  "fleckens.hu",
  "gustr.com",
  "jourrapide.com",
  "rhyta.com",
  "superrito.com",
  "teleworm.us",
  "getairmail.com",
  "mailtemp.info",
  "tempinbox.com",
  "mailforspam.com",
  "spambog.com",
  "spambog.de",
  "spambog.ru",
  "tempmailaddress.com",
  "tmpmail.org",
  "tmpmail.net",
  "mail-temporaire.fr",
  "wegwerfmail.de",
  "wegwerfmail.net",
  "wegwerfmail.org",
  "disposableemailaddresses.com",
  "discard.email",
  "mailnull.com",
  "e4ward.com",
  "incognitomail.org",
  "incognitomail.com",
  "mailexpire.com",
  "tempail.com",
  "fakemailgenerator.com",
  "binkmail.com",
  "bobmail.info",
  "devnullmail.com",
  "dodgeit.com",
  "dodgit.com",
  "dontreg.com",
  "emailmiser.com",
  "filzmail.com",
  "haltospam.com",
  "meltmail.com",
  "mt2015.com",
  "neverbox.com",
  "nobulk.com",
  "noclickemail.com",
  "nogmailspam.info",
  "nomail.xl.cx",
  "nospamfor.us",
  "nowmymail.com",
  "objectmail.com",
  "obobbo.com",
  "oneoffemail.com",
  "pookmail.com",
  "quickinbox.com",
  "rcpt.at",
  "recode.me",
  "safe-mail.net",
  "selfdestructingmail.com",
  "sendspamhere.com",
  "sogetthis.com",
  "soodonims.com",
  "spamavert.com",
  "spambox.us",
  "spamfree24.org",
  "spamhole.com",
  "spaml.com",
  "spammotel.com",
  "spamobox.com",
  "tempomail.fr",
  "temporaryemail.net",
  "temporaryinbox.com",
  "thankyou2010.com",
  "thisisnotmyrealemail.com",
  "trash2009.com",
  "uggsrock.com",
  "veryrealemail.com",
  "webm4il.info",
  "zoemail.org",
]);

export interface EmailValidationResult {
  valid: boolean;
  error?: string;
  normalizedEmail: string;
}

async function resolveMxWithTimeout(
  domain: string,
  timeoutMs = 3500
): Promise<{ status: "ok" | "no_mx" | "not_found" | "timeout" }> {
  try {
    const records = await Promise.race([
      dns.resolveMx(domain),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(Object.assign(new Error("DNS timeout"), { code: "ETIMEOUT" })), timeoutMs)
      ),
    ]);

    const usable = records.filter(
      (r) => typeof r.exchange === "string" && r.exchange.trim() !== "" && r.exchange.trim() !== "."
    );
    return usable.length > 0 ? { status: "ok" } : { status: "no_mx" };
  } catch (err) {
    const code = (err as { code?: string })?.code ?? "";
    if (code === "ENOTFOUND" || code === "NXDOMAIN") {
      return { status: "not_found" };
    }
    if (code === "ENODATA" || code === "NODATA") {
      return { status: "no_mx" };
    }
    // Temporary DNS hiccup / offline sandbox -> don't falsely lock out real users
    return { status: "timeout" };
  }
}

/**
 * 3-layer email validation at signup:
 * 1. Strict syntax & domain structure check
 * 2. Common email typo guard + 120+ disposable/burner domain blocker
 * 3. Live DNS MX record lookup to confirm the domain can actually receive email
 */
export async function validateEmailForSignup(
  rawEmail: string
): Promise<EmailValidationResult> {
  const normalizedEmail = String(rawEmail ?? "").trim().toLowerCase().slice(0, 120);

  if (!normalizedEmail || !EMAIL_SYNTAX_REGEX.test(normalizedEmail)) {
    return {
      valid: false,
      normalizedEmail,
      error: "Please enter a valid email address.",
    };
  }

  const [localPart, domain] = normalizedEmail.split("@");
  if (!localPart || !domain || localPart.length > 64 || domain.length > 253) {
    return {
      valid: false,
      normalizedEmail,
      error: "Please enter a valid email address.",
    };
  }

  if (localPart.startsWith(".") || localPart.endsWith(".") || localPart.includes("..")) {
    return {
      valid: false,
      normalizedEmail,
      error: "Please enter a valid email address.",
    };
  }

  // Layer 2A: Helpful typo catcher (e.g. gamil.com -> gmail.com)
  const suggestedDomain = COMMON_TYPO_DOMAINS[domain];
  if (suggestedDomain) {
    return {
      valid: false,
      normalizedEmail,
      error: `Did you mean ${localPart}@${suggestedDomain}? Please check your email spelling.`,
    };
  }

  // Layer 2B: Block disposable / temporary / placeholder domains
  const rootDomainParts = domain.split(".");
  const rootTwoPart =
    rootDomainParts.length >= 2
      ? rootDomainParts.slice(-2).join(".")
      : domain;
  if (
    DISPOSABLE_OR_FAKE_DOMAINS.has(domain) ||
    DISPOSABLE_OR_FAKE_DOMAINS.has(rootTwoPart)
  ) {
    return {
      valid: false,
      normalizedEmail,
      error:
        "Disposable or temporary email addresses are not allowed. Please use your real email address.",
    };
  }

  // Layer 3: Live DNS MX record verification
  const mx = await resolveMxWithTimeout(domain);
  if (mx.status === "not_found") {
    return {
      valid: false,
      normalizedEmail,
      error: `The email domain "@${domain}" does not exist. Please enter a real email address.`,
    };
  }
  if (mx.status === "no_mx") {
    return {
      valid: false,
      normalizedEmail,
      error: `The domain "@${domain}" cannot receive emails. Please enter a valid personal or work email.`,
    };
  }

  return { valid: true, normalizedEmail };
}
