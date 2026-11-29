import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { authErrorMessage, knownAuthErrorCode } from "@/lib/auth-errors";
import { safeCallbackPath } from "@/lib/safe-redirect";
import LoginForm from "./login-form";

/**
 * Sign in.
 *
 * Someone already signed in is sent on to where they were going instead of
 * being shown the form. Pressing "Continue with Google" while signed in is
 * how a Google account used to get attached to the wrong account (Google
 * sign-in QA, 29 Nov 2026), so the button shouldn't be in front of them.
 * If they arrived here with a sign-in problem, they go to /auth-error so
 * the message isn't lost.
 *
 * Rendered per request now (it reads the session), which also means the
 * Google button follows the current settings without a rebuild.
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string }>;
}) {
  const params = await searchParams;
  const destination = safeCallbackPath(params.callbackUrl ?? null, "/");
  const errorCode = knownAuthErrorCode(params.error);

  const session = await auth();
  if (session?.user) {
    if (errorCode) {
      redirect(`/auth-error?error=${errorCode}&next=${encodeURIComponent(destination)}`);
    }
    redirect(destination);
  }

  const googleEnabled = Boolean(
    process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET
  );
  return (
    <Suspense>
      <LoginForm googleEnabled={googleEnabled} problem={authErrorMessage(errorCode)} />
    </Suspense>
  );
}
