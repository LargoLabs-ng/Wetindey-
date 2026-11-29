"use client";

import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { GoogleIcon } from "@/components/google-icon";

/**
 * "Continue with Google", shared by sign-in and sign-up.
 *
 * Google takes a moment to open on a slow phone, and the button used to
 * look as if nothing had happened, which invited a second tap. Now it greys
 * out and says so. If the person comes back with the browser's Back button
 * (the page can be restored exactly as it was left), it switches back on.
 */
export function GoogleSignInButton({
  callbackUrl,
  className,
}: {
  callbackUrl: string;
  className: string;
}) {
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    const reset = (e: PageTransitionEvent) => {
      if (e.persisted) setOpening(false);
    };
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  return (
    <button
      type="button"
      disabled={opening}
      aria-busy={opening}
      onClick={() => {
        setOpening(true);
        signIn("google", { callbackUrl }).catch(() => setOpening(false));
      }}
      className={`${className} disabled:cursor-wait disabled:opacity-60`}
    >
      <GoogleIcon />
      {opening ? "Opening Google…" : "Continue with Google"}
    </button>
  );
}
