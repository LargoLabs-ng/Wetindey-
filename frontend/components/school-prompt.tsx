"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { GraduationCap, X } from "lucide-react";

const DISMISSED_KEY = "wd-school-prompt-dismissed";

/**
 * "Pick your school", for Google sign-ups who haven't chosen one (they skip
 * the sign-up form that asks). Never in the way: it sits on the home page,
 * one tap hides it, and that choice is remembered on this device.
 */
export function SchoolPrompt() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    let dismissed = false;
    try {
      dismissed = window.localStorage.getItem(DISMISSED_KEY) === "1";
    } catch {}
    if (dismissed) return;
    let cancelled = false;
    fetch("/api/account/school-prompt")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d?.show === true) setShow(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!show) return null;

  function dismiss() {
    setShow(false);
    try {
      window.localStorage.setItem(DISMISSED_KEY, "1");
    } catch {}
  }

  return (
    <section
      aria-label="Pick your school"
      className="relative mt-8 flex items-start gap-3 rounded-2xl border border-line bg-card p-4 pr-11 sm:items-center sm:p-5 sm:pr-12"
    >
      <GraduationCap className="mt-0.5 h-6 w-6 shrink-0 text-purple sm:mt-0" />
      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:justify-between sm:gap-4">
        <div>
          <p className="font-bold text-ink">Pick your school</p>
          <p className="text-sm text-ink-2">
            Events at your campus will show up first.
          </p>
        </div>
        <Link
          href="/profile#where-you-study"
          className="mt-3 inline-block rounded-xl bg-purple px-4 py-2 text-sm font-semibold text-white hover:bg-purple-deep sm:mt-0 sm:shrink-0"
        >
          Choose my school
        </Link>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Not now"
        className="absolute right-2 top-2 rounded-lg p-2 text-ink-3 hover:text-ink"
      >
        <X className="h-4 w-4" />
      </button>
    </section>
  );
}
