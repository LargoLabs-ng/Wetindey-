import { after, NextRequest, NextResponse } from "next/server";
import { allowRequest } from "@/lib/notifications/rate-limit";
import { findAccountByEmail, sendPasswordResetEmail } from "@/lib/password-emails";

/**
 * POST /api/auth/forgot-password — { email }
 *
 * Emails a reset link if the address has an account. The answer is the SAME
 * whether it does or not, and it comes back before any email is sent, so
 * neither the words nor the speed of the reply tell anyone which addresses
 * have accounts here.
 *
 * Limits (best effort, in memory, per server instance — like ticket
 * recovery): one email per address per minute and five per hour, and twenty
 * requests per hour from one connection. Going over the limit gets the same
 * answer; the email just isn't sent.
 */
const SAME_ANSWER = {
  sent: true,
  message:
    "If there's an account for that email, we've sent a link to reset the password. Check your inbox and spam folder.",
};

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const allowed =
    allowRequest(`pw-reset:ip:${ip}`, 20, 60 * 60_000) &&
    allowRequest(`pw-reset:minute:${email}`, 1, 60_000) &&
    allowRequest(`pw-reset:hour:${email}`, 5, 60 * 60_000);

  if (allowed) {
    // After the reply has gone: looking the account up and sending the email
    // take time only when the account exists, and that difference must not
    // show in how long this request takes.
    after(async () => {
      try {
        const account = await findAccountByEmail(email);
        if (account) await sendPasswordResetEmail(account);
      } catch (error) {
        console.error("Password reset email failed:", error);
      }
    });
  }

  return NextResponse.json(SAME_ANSWER);
}
