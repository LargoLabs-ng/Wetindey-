import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/authz";
import { findAccountById, sendPasswordResetEmail } from "@/lib/password-emails";

// One email a minute per account. Its own small map rather than the shared
// limiter, so a send that FAILED can be forgotten and retried at once —
// otherwise the retry would be told "we just sent one" when nothing went.
const lastSent = new Map<string, number>();
const COOLDOWN_MS = 60_000;

/**
 * POST /api/account/password/link
 *
 * "Set a password" on Profile, for accounts that sign in with Google and
 * have none. It emails the same one-hour link as "Forgot password?" rather
 * than setting one on the spot: being signed in proves you have the device,
 * the email proves you own the inbox, and adding a password should need both.
 */
export async function POST() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const account = await findAccountById(userId);
  if (!account) return NextResponse.json({ error: "Account not found." }, { status: 404 });

  if (Date.now() - (lastSent.get(userId) ?? 0) < COOLDOWN_MS) {
    return NextResponse.json(
      { error: "We just sent one. Give it a minute, and check your spam folder too.", email: account.email },
      { status: 429 }
    );
  }

  lastSent.set(userId, Date.now());
  const sent = await sendPasswordResetEmail(account);
  if (!sent) {
    lastSent.delete(userId);
    return NextResponse.json({ error: "We couldn't send the email just now. Please try again." }, { status: 502 });
  }
  return NextResponse.json({ sent: true, email: account.email });
}
