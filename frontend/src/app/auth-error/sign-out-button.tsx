"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";

/** Signs out, then opens sign-in so they can choose the other account. */
export function SignOutAndRetry({ retryHref }: { retryHref: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        signOut({ callbackUrl: retryHref });
      }}
      className="w-full rounded-xl bg-purple py-2.5 font-semibold text-white transition-colors hover:bg-purple-deep disabled:opacity-60"
    >
      {busy ? "Signing out…" : "Sign out and try again"}
    </button>
  );
}
