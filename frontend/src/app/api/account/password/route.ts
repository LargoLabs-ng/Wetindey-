import { after, NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getSessionUserId } from "@/lib/authz";
import { hashPassword, verifyPassword } from "@/lib/password";
import { checkNewPassword } from "@/lib/password-reset";
import { findAccountById, sendPasswordChangedEmail } from "@/lib/password-emails";
import { allowRequest } from "@/lib/notifications/rate-limit";

/**
 * POST /api/account/password — { currentPassword, newPassword }
 *
 * Change password from Profile. Needs the current password, so a phone left
 * signed in on a desk is not enough to lock the owner out. Wrong guesses are
 * capped. Accounts with no password yet use /api/account/password/link,
 * which emails them a link instead.
 */
export async function POST(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const account = await findAccountById(userId);
  if (!account) return NextResponse.json({ error: "Account not found." }, { status: 404 });
  if (!account.passwordHash) {
    return NextResponse.json(
      { error: "This account doesn't have a password yet. Use “Email me a link” to set one." },
      { status: 400 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const current = typeof body?.currentPassword === "string" ? body.currentPassword : "";
  const next = body?.newPassword;

  const check = checkNewPassword(next);
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 });

  // Counted before checking, so guessing is capped whether or not it's right.
  if (!allowRequest(`pw-change:${userId}`, 5, 15 * 60_000)) {
    return NextResponse.json(
      { error: "Too many tries. Wait 15 minutes, or use “Forgot password?” on the sign-in page." },
      { status: 429 }
    );
  }

  if (!current || !(await verifyPassword(current, account.passwordHash))) {
    return NextResponse.json({ error: "Your current password isn't right." }, { status: 400 });
  }
  if (current === next) {
    return NextResponse.json({ error: "Choose a password you aren't using now." }, { status: 400 });
  }

  const [updated] = await db
    .update(users)
    .set({ passwordHash: await hashPassword(next as string), updatedAt: new Date() })
    .where(and(eq(users.id, userId), eq(users.passwordHash, account.passwordHash)))
    .returning({ id: users.id });
  if (!updated) {
    return NextResponse.json(
      { error: "Your password was changed somewhere else just now. Reload and try again." },
      { status: 409 }
    );
  }

  after(async () => {
    try {
      await sendPasswordChangedEmail(account, "profile");
    } catch (error) {
      console.error("Password-changed email failed:", error);
    }
  });

  return NextResponse.json({ ok: true });
}
