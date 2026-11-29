import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { safeCallbackPath } from "@/lib/safe-redirect";
import SignupForm from "./signup-form";

/**
 * Sign up. Someone already signed in is sent on instead — same reason as
 * /login: the Google button must not be offered inside an existing session.
 */
export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; hosting?: string }>;
}) {
  const params = await searchParams;
  const session = await auth();
  if (session?.user) {
    // Hosting sign-ups go to /organiser, which routes an organiser onward.
    const fallback = params.hosting === "1" ? "/organiser" : "/";
    redirect(safeCallbackPath(params.callbackUrl ?? null, fallback));
  }

  const googleEnabled = Boolean(
    process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET
  );
  return (
    <Suspense>
      <SignupForm googleEnabled={googleEnabled} />
    </Suspense>
  );
}
