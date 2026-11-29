/**
 * What happens when someone signs in with Google using an email address
 * that already has a Wetin Dey account.
 *
 * Google sign-in is allowed to join an existing account with the same email
 * (`allowDangerousEmailAccountLinking` in auth.ts): without that, a student
 * who signed up with a password and later taps "Continue with Google" would
 * be refused. The danger is the other order of events:
 *
 *   1. Someone who does NOT own ada@gmail.com signs up with it and a
 *      password. Nothing checks the inbox at signup.
 *   2. Ada later taps "Continue with Google". Google proves she owns the
 *      address, and Auth.js joins her into that same account.
 *   3. The impostor still knows the password, so now two people share
 *      Ada's account — her tickets, her events, her payouts.
 *
 * The rule: a password is only trusted once its owner has proved the email
 * is theirs (the confirmation link from checkout). If Google proves
 * ownership of an address whose password was never confirmed, the password
 * goes. The real owner signs in with Google; whoever set the password can't
 * get back in with it. A confirmed password is kept, because its owner has
 * already shown the inbox is theirs.
 *
 * Pure, so every case is unit-tested; auth.ts does the database part.
 */

export type ExistingAccount = {
  hasPassword: boolean;
  emailVerified: boolean;
} | null;

export type GoogleLinkDecision =
  /** Sign in (or create the account) as normal. */
  | "allow"
  /** Sign in, but remove the never-confirmed password first. */
  | "allow-drop-password"
  /** Refuse: Google hasn't confirmed this address either. */
  | "deny";

export function decideGoogleLink(input: {
  googleEmailVerified: boolean;
  existing: ExistingAccount;
}): GoogleLinkDecision {
  // Without Google's confirmation, a Google sign-in proves nothing about the
  // address, so it must never be joined to anyone's account.
  if (!input.googleEmailVerified) return "deny";
  const existing = input.existing;
  if (!existing) return "allow";
  if (existing.hasPassword && !existing.emailVerified) return "allow-drop-password";
  return "allow";
}

/** Same address, ignoring capitals and stray spaces. Empty never matches. */
export function emailsMatch(
  a: string | null | undefined,
  b: string | null | undefined
): boolean {
  const x = (a ?? "").trim().toLowerCase();
  const y = (b ?? "").trim().toLowerCase();
  return x !== "" && x === y;
}

/**
 * Someone is ALREADY signed in and presses "Continue with Google".
 *
 * Left to itself, Auth.js attaches that Google account to whoever is signed
 * in, whatever its email. That allowed this (found in the Google sign-in QA
 * audit, 29 Nov 2026):
 *
 *   1. An impostor signs up as ada@gmail.com with a password. Nothing checks
 *      the inbox.
 *   2. Still signed in, they press Continue with Google with THEIR OWN
 *      Google account. It gets attached to the ada@gmail.com account, and
 *      the address was then marked confirmed.
 *   3. When Ada later signs in with Google she lands in that same account,
 *      and because it "looks confirmed" the impostor's password survives.
 *
 * The rule: while signed in, a Google account may only be used if it is
 * already this account's own Google login, or Google has confirmed the SAME
 * address as the signed-in account. Anything else is refused, and the
 * person is told to sign out first.
 */
export type SignedInGoogleDecision = "continue" | "refuse";

export function decideSignedInGoogle(input: {
  signedInUserId: string;
  signedInEmail: string;
  googleEmail: string;
  googleEmailVerified: boolean;
  /** Which Wetin Dey account this exact Google login is already attached to, if any. */
  googleLinkedToUserId: string | null;
}): SignedInGoogleDecision {
  // Already their own Google login: nothing new is being attached.
  if (input.googleLinkedToUserId === input.signedInUserId) return "continue";
  // Attached to somebody else: never switch or merge from inside a session.
  if (input.googleLinkedToUserId) return "refuse";
  // A new Google login may only join the account if Google confirmed the
  // very same address.
  if (input.googleEmailVerified && emailsMatch(input.signedInEmail, input.googleEmail)) {
    return "continue";
  }
  return "refuse";
}
