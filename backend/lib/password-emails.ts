import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { appUrl } from "@/lib/app-url";
import { BRAND_NAME } from "@/lib/brand";
import { escapeHtml, sendEmailWithResult } from "@/lib/email-service";
import { createResetToken } from "@/lib/password-reset";

/**
 * The two password emails: the reset link, and the "your password was
 * changed" alert. Same plain layout as the email-verification message.
 */

type Account = {
  id: string;
  email: string;
  firstName: string | null;
  passwordHash: string | null;
};

/** Looks an account up by address, any capitalisation or stray spaces. */
export async function findAccountByEmail(email: string): Promise<Account | null> {
  const normalised = email.trim().toLowerCase();
  const [row] = await db
    .select({
      id: users.id,
      email: users.email,
      firstName: users.firstName,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .where(sql`lower(trim(${users.email})) = ${normalised}`)
    .limit(1);
  return row ?? null;
}

export async function findAccountById(userId: string): Promise<Account | null> {
  const [row] = await db
    .select({
      id: users.id,
      email: users.email,
      firstName: users.firstName,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return row ?? null;
}

function layout(body: string): string {
  return `
    <!DOCTYPE html>
    <html>
      <head><meta charset="utf-8"></head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; line-height: 1.5; color: #1f1a2e; background-color: #f8f7f3; margin: 0; padding: 24px 12px;">
        <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 12px; padding: 28px 22px;">
          ${body}
          <p style="margin: 24px 0 0 0; font-size: 12px; color: #9a96a8;">© ${BRAND_NAME}</p>
        </div>
      </body>
    </html>
  `;
}

const button = (href: string, label: string) =>
  `<a href="${escapeHtml(href)}" style="display: inline-block; background: #6c3cff; color: #ffffff; text-decoration: none; font-weight: 700; padding: 12px 22px; border-radius: 10px;">${escapeHtml(label)}</a>`;

/** Email the reset (or "set a password") link. Returns whether it left. */
export async function sendPasswordResetEmail(account: Account): Promise<boolean> {
  const token = createResetToken({
    userId: account.id,
    email: account.email,
    passwordHash: account.passwordHash,
  });
  const link = appUrl(`/reset-password?token=${encodeURIComponent(token)}`);
  const hasPassword = Boolean(account.passwordHash);
  const greeting = account.firstName ? `Hi ${escapeHtml(account.firstName)},` : "Hi,";

  const result = await sendEmailWithResult({
    to: account.email,
    subject: hasPassword
      ? `Reset your ${BRAND_NAME} password`
      : `Set a password for ${BRAND_NAME}`,
    html: layout(`
      <p style="margin: 0 0 12px 0;">${greeting}</p>
      <p style="margin: 0 0 20px 0;">${
        hasPassword
          ? "Someone asked to reset the password for this account. If it was you, tap the button to choose a new one."
          : "Your account signs in with Google and doesn't have a password yet. Tap the button to set one, so you can also sign in with your email."
      }</p>
      <p style="margin: 0 0 24px 0;">${button(link, hasPassword ? "Choose a new password" : "Set a password")}</p>
      <p style="margin: 0; font-size: 13px; color: #6b6780;">The link works for 1 hour, and only once. If you didn't ask for this, ignore this email — your password stays as it is.</p>
    `),
  });
  return result.ok;
}

/** Tell the owner their password just changed, in case it wasn't them. */
export async function sendPasswordChangedEmail(account: Account, how: "reset" | "profile"): Promise<boolean> {
  const when = new Date().toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Lagos",
  });
  const greeting = account.firstName ? `Hi ${escapeHtml(account.firstName)},` : "Hi,";
  const result = await sendEmailWithResult({
    to: account.email,
    subject: `Your ${BRAND_NAME} password was changed`,
    html: layout(`
      <p style="margin: 0 0 12px 0;">${greeting}</p>
      <p style="margin: 0 0 12px 0;">The password for this account was ${
        how === "reset" ? "reset using an emailed link" : "changed from the Profile page"
      } on ${escapeHtml(when)} (Lagos time).</p>
      <p style="margin: 0 0 20px 0;"><strong>If this was you</strong>, there's nothing to do.</p>
      <p style="margin: 0 0 20px 0;"><strong>If it wasn't</strong>, reset your password straight away — that stops whoever did this from signing in with it.</p>
      <p style="margin: 0;">${button(appUrl("/forgot-password"), "Reset my password")}</p>
    `),
  });
  return result.ok;
}
