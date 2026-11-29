"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Check, KeyRound } from "lucide-react";

/**
 * Change password (needs the current one), or — for an account with no
 * password, which signs in with Google — "Email me a link" to set one.
 * Setting one goes through the inbox on purpose: being signed in on a
 * device shouldn't be enough to add a new way into the account.
 */
export function PasswordSection({
  hasPassword,
  email,
  field,
  label,
}: {
  hasPassword: boolean;
  email: string;
  field: string;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function change(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setDone(null);
    if (next.length < 8) return setError("Use at least 8 characters.");
    if (next !== confirm) return setError("The two new passwords don't match.");
    setBusy(true);
    try {
      const res = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setError(data.error ?? "Couldn't change it. Try again.");
      setCurrent("");
      setNext("");
      setConfirm("");
      setOpen(false);
      setDone("Password changed. We've emailed you to confirm.");
    } catch {
      setError("Network error — try again.");
    } finally {
      setBusy(false);
    }
  }

  async function emailLink() {
    setError(null);
    setDone(null);
    setBusy(true);
    try {
      const res = await fetch("/api/account/password/link", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setError(data.error ?? "Couldn't send it. Try again.");
      setDone(`Sent to ${data.email ?? email}. The link works for 1 hour.`);
    } catch {
      setError("Network error — try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-6 rounded-2xl border border-line bg-card p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-lg font-extrabold tracking-[-0.02em] text-ink">
        <KeyRound className="h-5 w-5 text-purple" />
        Password
      </h2>

      {!hasPassword ? (
        <>
          <p className="mt-1 text-sm text-ink-2">
            You sign in with Google and don&apos;t have a password yet. Set one
            and you can also sign in with your email. We&apos;ll email you a
            link to do it.
          </p>
          <button
            type="button"
            onClick={emailLink}
            disabled={busy}
            className="mt-4 rounded-xl bg-purple px-5 py-2.5 font-semibold text-white hover:bg-purple-deep disabled:opacity-60"
          >
            {busy ? "Sending…" : "Email me a link"}
          </button>
        </>
      ) : !open ? (
        <>
          <p className="mt-1 text-sm text-ink-2">
            Change the password you sign in with.
          </p>
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              setDone(null);
            }}
            className="mt-4 rounded-xl border border-line px-5 py-2.5 font-semibold text-ink hover:border-purple"
          >
            Change password
          </button>
        </>
      ) : (
        <form onSubmit={change} className="mt-4 space-y-4">
          {/* Tells password managers which account this is. */}
          <input type="email" value={email} autoComplete="username" readOnly hidden />
          <div>
            <label htmlFor="current-password" className={label}>
              Current password
            </label>
            <input
              id="current-password"
              type="password"
              required
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              className={field}
            />
          </div>
          <div>
            <label htmlFor="profile-new-password" className={label}>
              New password
            </label>
            <input
              id="profile-new-password"
              type="password"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              className={field}
            />
            <p className="mt-1 text-xs text-ink-3">At least 8 characters.</p>
          </div>
          <div>
            <label htmlFor="profile-confirm-password" className={label}>
              New password again
            </label>
            <input
              id="profile-confirm-password"
              type="password"
              required
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className={field}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-purple px-5 py-2.5 font-semibold text-white hover:bg-purple-deep disabled:opacity-60"
            >
              {busy ? "Saving…" : "Save new password"}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setError(null);
              }}
              className="px-2 py-2.5 text-sm font-semibold text-ink-2 hover:text-ink"
            >
              Cancel
            </button>
          </div>
          <p className="text-xs text-ink-3">
            Forgotten your current one?{" "}
            <Link href="/forgot-password" className="font-semibold text-purple hover:underline">
              Reset it by email
            </Link>
          </p>
        </form>
      )}

      {error && <p role="alert" className="mt-3 text-sm text-coral">{error}</p>}
      {done && (
        <p role="status" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-ok">
          <Check className="h-4 w-4" />
          {done}
        </p>
      )}
    </section>
  );
}
