import { after, NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { hashPassword } from "@/lib/password";
import {
  checkNewPassword,
  claimMatchesAccount,
  readResetToken,
} from "@/lib/password-reset";
import { findAccountById, sendPasswordChangedEmail } from "@/lib/password-emails";
import { allowRequest } from "@/lib/notifications/rate-limit";

/**
 * GET  /api/auth/reset-password?token=…
 *   Is this link still good? Lets the page say "expired" up front instead of
 *   after someone has typed a new password twice.
 *
 * POST /api/auth/reset-password — { token, password }
 *   Sets the new password. The link then stops working (see
 *   lib/password-reset.ts), and the owner gets a "password changed" email.
 */

const DEAD_LINK =
  "This link has expired or has already been used. Ask for a new one.";

async function checkLink(token: string | null) {
  const claim = readResetToken(token);
  if (!claim) return null;
  const account = await findAccountById(claim.userId);
  if (!account || !claimMatchesAccount(claim, account)) return null;
  return account;
}

export async function GET(request: NextRequest) {
  const account = await checkLink(request.nextUrl.searchParams.get("token"));
  if (!account) return NextResponse.json({ valid: false, error: DEAD_LINK });
  return NextResponse.json({
    valid: true,
    email: account.email,
    // "Choose a new password" or, for a Google-only account, "Set a password".
    hasPassword: Boolean(account.passwordHash),
  });
}

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!allowRequest(`pw-reset-submit:${ip}`, 30, 60 * 60_000)) {
    return NextResponse.json({ error: "Too many tries. Wait a while and try again." }, { status: 429 });
  }

  const body = await request.json().catch(() => ({}));
  const password = body?.password;
  const check = checkNewPassword(password);
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 });

  const account = await checkLink(typeof body?.token === "string" ? body.token : null);
  if (!account) return NextResponse.json({ error: DEAD_LINK }, { status: 410 });

  const passwordHash = await hashPassword(password as string);

  // Only if the password is still the one the link was made for. Two tabs
  // submitting the same link at once: the first wins, the second finds the
  // password already changed and gets "already used".
  const previous = account.passwordHash;
  const [updated] = await db
    .update(users)
    .set({ passwordHash, updatedAt: new Date() })
    .where(
      and(
        eq(users.id, account.id),
        previous === null ? isNull(users.passwordHash) : eq(users.passwordHash, previous)
      )
    )
    .returning({ id: users.id });
  if (!updated) return NextResponse.json({ error: DEAD_LINK }, { status: 410 });

  // Opening a link sent to this inbox proves they own it.
  await db
    .update(users)
    .set({ emailVerified: new Date() })
    .where(and(eq(users.id, account.id), isNull(users.emailVerified)));

  after(async () => {
    try {
      await sendPasswordChangedEmail(account, "reset");
    } catch (error) {
      console.error("Password-changed email failed:", error);
    }
  });

  return NextResponse.json({ ok: true, email: account.email });
}
