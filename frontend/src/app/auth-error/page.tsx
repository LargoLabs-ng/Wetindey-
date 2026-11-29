import Link from "next/link";
import { auth } from "@/auth";
import { WordMark } from "@/components/wordmark";
import { authErrorMessage } from "@/lib/auth-errors";
import { safeCallbackPath } from "@/lib/safe-redirect";
import { SignOutAndRetry } from "./sign-out-button";

/**
 * Where Auth.js sends sign-in problems (pages.error in auth.ts), and where
 * /login forwards a problem when the person is already signed in.
 *
 * Replaces Auth.js's built-in page, which answered an expired or broken
 * Google sign-in with "Server error — there is a problem with the server
 * configuration". Only fixed sentences from lib/auth-errors.ts are shown;
 * nothing from the address is printed.
 */
export default async function AuthErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const params = await searchParams;
  const next = safeCallbackPath(params.next ?? null, "/");
  const problem = authErrorMessage(params.error ?? "Configuration")!;
  const signedIn = Boolean((await auth())?.user);
  const retryHref = next === "/" ? "/login" : `/login?callbackUrl=${encodeURIComponent(next)}`;

  return (
    <main className="wd-night flex min-h-screen items-center justify-center bg-cream px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mb-5"><WordMark size="lg" /></div>
          <h1 className="text-2xl font-bold text-ink">{problem.title}</h1>
        </div>

        <div role="alert" className="space-y-4 rounded-2xl border border-line bg-card p-6">
          <p className="text-ink-2">{problem.message}</p>

          {signedIn && problem.signOutFirst ? (
            <>
              <SignOutAndRetry retryHref={retryHref} />
              <Link
                href={next}
                className="block w-full rounded-xl border border-line py-2.5 text-center font-semibold text-ink hover:bg-surface-2"
              >
                Stay signed in
              </Link>
            </>
          ) : signedIn ? (
            <Link
              href={next}
              className="block w-full rounded-xl bg-purple py-2.5 text-center font-semibold text-white hover:bg-purple-deep"
            >
              Continue
            </Link>
          ) : (
            <Link
              href={retryHref}
              className="block w-full rounded-xl bg-purple py-2.5 text-center font-semibold text-white hover:bg-purple-deep"
            >
              Back to sign in
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}
