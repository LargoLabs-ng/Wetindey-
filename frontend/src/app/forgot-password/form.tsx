"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Mail } from "lucide-react";
import { WordMark } from "@/components/wordmark";

const field =
  "w-full rounded-xl border border-line bg-cream px-3 py-2.5 text-ink placeholder:text-ink-3 focus:outline-none focus:ring-2 focus:ring-purple";

/**
 * "Forgot password?" — type your email, get a link.
 *
 * The reply is the same whether or not there's an account for the address
 * (see the API route), so this page never says "no account found".
 */
export function ForgotPasswordForm() {
  const params = useSearchParams();
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Something went wrong. Try again.");
        return;
      }
      setSent(data.message);
    } catch {
      setError("Network error — try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="wd-night min-h-screen flex items-center justify-center bg-cream px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mb-5"><WordMark size="lg" /></div>
          <h1 className="text-2xl font-bold text-ink">Reset your password</h1>
          <p className="mt-1 text-sm text-ink-2">
            Put in the email you sign in with and we&apos;ll send you a link.
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-card p-6">
          {sent ? (
            <div role="status" className="text-center">
              <Mail className="mx-auto h-8 w-8 text-purple" />
              <p className="mt-3 text-ink">{sent}</p>
              <p className="mt-3 text-sm text-ink-2">
                The link works for 1 hour. Nothing after a few minutes?{" "}
                <button
                  type="button"
                  onClick={() => setSent(null)}
                  className="font-semibold text-purple hover:underline"
                >
                  Try again
                </button>
              </p>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              {error && <p role="alert" className="text-sm text-error">{error}</p>}
              <div>
                <label htmlFor="forgot-email" className="mb-1 block text-sm font-medium text-ink">
                  Email
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={field}
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-purple py-2.5 font-semibold text-white transition-colors hover:bg-purple-deep disabled:opacity-60"
              >
                {busy ? "Sending…" : "Send me a link"}
              </button>
            </form>
          )}
        </div>

        <p className="mt-4 text-center text-sm text-ink-2">
          Remembered it?{" "}
          <Link href="/login" className="font-semibold text-purple">
            Back to sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
