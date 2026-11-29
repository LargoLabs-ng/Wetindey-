import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Password reset links, without a new database table.
 *
 * Same idea as the email-verification link (lib/email-verification.ts): the
 * link carries a signed token — who, which address, when it expires — and
 * nobody can make or alter one without AUTH_SECRET.
 *
 * Two things a reset link needs that a verification link doesn't:
 *
 *   SHORT LIFE. One hour, not a day. Whoever holds the link can take the
 *   account over, so it should not sit usable in an inbox for long.
 *
 *   SINGLE USE. The token also carries a fingerprint of the account's
 *   CURRENT password (a hash of the stored hash, never the password). The
 *   moment the password changes — through this link, through Profile, any
 *   way at all — the fingerprint no longer matches and every reset link sent
 *   before that stops working. So a link used once is dead, and a link
 *   someone else got hold of dies as soon as the owner changes their
 *   password. No "used tokens" table needed.
 *
 * Accounts with no password yet (made by Google sign-in) get a fingerprint of
 * "no password", so the same link lets them set one, once.
 */

export const RESET_TTL_MS = 60 * 60 * 1000;

/** Same limits as sign-up's minimum, plus a ceiling bcrypt can handle. */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

type Payload = { u: string; e: string; f: string; x: number };

export type ResetClaim = { userId: string; email: string; fingerprint: string };

function secret(explicit?: string): string {
  const value = explicit ?? process.env.AUTH_SECRET;
  if (!value) throw new Error("AUTH_SECRET is not set; cannot sign reset links.");
  return value;
}

function sign(body: string, key: string): string {
  // Its own prefix, so a verification token can never pass as a reset token.
  return createHmac("sha256", key).update(`password-reset:${body}`).digest("base64url");
}

/** A short fingerprint of the stored password hash (or of "no password"). */
export function passwordFingerprint(
  passwordHash: string | null | undefined,
  options: { secret?: string } = {}
): string {
  return createHmac("sha256", secret(options.secret))
    .update(`password-fingerprint:${passwordHash ?? "<none>"}`)
    .digest("base64url")
    .slice(0, 22);
}

export function createResetToken(
  input: { userId: string; email: string; passwordHash: string | null },
  options: { now?: number; secret?: string } = {}
): string {
  const key = secret(options.secret);
  const payload: Payload = {
    u: input.userId,
    e: input.email.trim().toLowerCase(),
    f: passwordFingerprint(input.passwordHash, { secret: key }),
    x: (options.now ?? Date.now()) + RESET_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body, key)}`;
}

/** The token's contents if it is genuine and unexpired, else null. */
export function readResetToken(
  token: string | null | undefined,
  options: { now?: number; secret?: string } = {}
): ResetClaim | null {
  if (!token || token.length > 2000) return null;
  const [body, signature, extra] = token.split(".");
  if (!body || !signature || extra !== undefined) return null;

  const expected = Buffer.from(sign(body, secret(options.secret)));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    return null;
  }

  let payload: Payload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (
    typeof payload?.u !== "string" ||
    typeof payload?.e !== "string" ||
    typeof payload?.f !== "string" ||
    typeof payload?.x !== "number"
  ) {
    return null;
  }
  if ((options.now ?? Date.now()) > payload.x) return null;

  return { userId: payload.u, email: payload.e, fingerprint: payload.f };
}

/**
 * Is this claim still good for this account as it is right now? The address
 * must still be the account's, and the password must not have changed since
 * the link was sent.
 */
export function claimMatchesAccount(
  claim: ResetClaim,
  account: { email: string; passwordHash: string | null },
  options: { secret?: string } = {}
): boolean {
  if (account.email.trim().toLowerCase() !== claim.email) return false;
  const current = Buffer.from(passwordFingerprint(account.passwordHash, options));
  const given = Buffer.from(claim.fingerprint);
  return current.length === given.length && timingSafeEqual(current, given);
}

export type PasswordCheck = { ok: true } | { ok: false; error: string };

/** The rule every new password goes through, wherever it is set. */
export function checkNewPassword(password: unknown): PasswordCheck {
  if (typeof password !== "string" || password.length < PASSWORD_MIN) {
    return { ok: false, error: `Use at least ${PASSWORD_MIN} characters.` };
  }
  // bcrypt only looks at the first 72 bytes; anything after is silently
  // ignored, which would make a long password weaker than it looks.
  if (Buffer.byteLength(password, "utf8") > PASSWORD_MAX) {
    return { ok: false, error: `Keep it under ${PASSWORD_MAX} characters.` };
  }
  return { ok: true };
}
