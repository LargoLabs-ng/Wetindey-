"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { WordMark } from "@/components/wordmark";

const field =
  "w-full rounded-xl border border-line bg-cream px-3 py-2.5 text-ink placeholder:text-ink-3 focus:outline-none focus:ring-2 focus:ring-purple";

type LinkState =
  | { kind: "checking" }
  | { kind: "dead"; message: string }
  | { kind: "ready"; email: string; hasPassword: boolean }
  | { kind: "done"; email: string };

/**
 * The page the emailed link opens. Checks the link first, so an expired one
 * says so before anyone types anything.
 */
export function ResetPasswordForm() {
  const token = useSearchParams().get("token") ?? "";
  const [state, setState] = useState<LinkState>({ kind: "checking" });
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/auth/reset-password?token=${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        setState(
          d.valid
            ? { kind: "ready", email: d.email, hasPassword: d.hasPassword }
            : { kind: "dead", message: d.error }
        );
      })
      .catch(() => {
        if (!cancelled) setState({ kind: "dead", message: "We couldn't check this link. Reload the page to try again." });
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("Use at least 8 characters.");
    if (password !== confirm) return setError("The two passwords don't match.");

    setBusy(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 410) return setState({ kind: "dead", message: data.error });
      if (!res.ok) return setError(data.error ?? "Something went wrong. Try again.");
      setState({ kind: "done", email: data.email });
    } catch {
      setError("Network error — try again.");
    } finally {
      setBusy(false);
    }
  }

  const setting = state.kind === "ready" && !state.hasPassword;

  return (
    <main className="wd-night min-h-screen flex items-center justify-center bg-cream px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mb-5"><WordMark size="lg" /></div>
          <h1 className="text-2xl font-bold text-ink">
            {setting ? "Set a password" : "Choose a new password"}
          </h1>
          {state.kind === "ready" && (
            <p className="mt-1 break-all text-sm text-ink-2">For {state.email}</p>
          )}
        </div>

        <div className="rounded-2xl border border-line bg-card p-6">
          {state.kind === "checking" && (
            <p className="flex items-center justify-center gap-2 text-ink-2">
              <Loader2 className="h-4 w-4 animate-spin" /> Checking your link…
            </p>
          )}

          {state.kind === "dead" && (
            <div role="alert" className="space-y-4 text-center">
              <p className="text-ink">{state.message}</p>
              <Link
                href="/forgot-password"
                className="block w-full rounded-xl bg-purple py-2.5 font-semibold text-white hover:bg-purple-deep"
              >
                Send me a new link
              </Link>
            </div>
          )}

          {state.kind === "done" && (
            <div role="status" className="space-y-4 text-center">
              <CheckCircle2 className="mx-auto h-9 w-9 text-success" />
              <p className="text-ink">
                Done. Sign in with your new password.
              </p>
              <Link
                href="/login"
                className="block w-full rounded-xl bg-purple py-2.5 font-semibold text-white hover:bg-purple-deep"
              >
                Sign in
              </Link>
            </div>
          )}

          {state.kind === "ready" && (
            <form onSubmit={submit} className="space-y-4">
              {error && <p role="alert" className="text-sm text-error">{error}</p>}
              {/* Lets password managers save the new password against the right account. */}
              <input type="email" value={state.email} autoComplete="username" readOnly hidden />
              <div>
                <label htmlFor="new-password" className="mb-1 block text-sm font-medium text-ink">
                  New password
                </label>
                <div className="relative">
                  <input
                    id="new-password"
                    type={show ? "text" : "password"}
                    required
                    minLength={8}
                    maxLength={72}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${field} pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShow((v) => !v)}
                    aria-label={show ? "Hide password" : "Show password"}
                    className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-ink-2 hover:text-ink"
                  >
                    {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p className="mt-1 text-xs text-ink-2">At least 8 characters.</p>
              </div>
              <div>
                <label htmlFor="confirm-password" className="mb-1 block text-sm font-medium text-ink">
                  Type it again
                </label>
                <input
                  id="confirm-password"
                  type={show ? "text" : "password"}
                  required
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className={field}
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-purple py-2.5 font-semibold text-white transition-colors hover:bg-purple-deep disabled:opacity-60"
              >
                {busy ? "Saving…" : setting ? "Set password" : "Save new password"}
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
