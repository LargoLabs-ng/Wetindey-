import Link from "next/link";
import type { ReactNode } from "react";
import { WordMark } from "@/components/wordmark";

/**
 * Shared layout for the Privacy Policy and Terms of Service.
 *
 * Public, plain and readable on a phone: one column, comfortable line
 * length, a list of sections to jump to, and the date it last changed.
 * Server-rendered with no sign-in, so Google's reviewers (and anyone else)
 * can read it without an account.
 */

export type LegalSection = { id: string; title: string; body: ReactNode };

export const LEGAL_CONTACT_EMAIL = "largo.labs1@gmail.com";

export function LegalPage({
  title,
  updated,
  intro,
  sections,
  otherDoc,
}: {
  title: string;
  updated: string;
  intro: ReactNode;
  sections: LegalSection[];
  otherDoc: { href: string; label: string };
}) {
  return (
    <div className="min-h-screen bg-cream text-ink">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4 sm:px-6">
          <WordMark />
          <Link href="/" className="text-sm font-semibold text-ink-2 hover:text-ink">
            Back to Wetin Dey
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-2 text-sm text-ink-3">Last updated: {updated}</p>

        <div className="mt-6 space-y-4 text-[15px] leading-7 text-ink-2 sm:text-base">{intro}</div>

        <nav aria-label="On this page" className="mt-8 rounded-2xl border border-line bg-card p-5">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-ink-3">On this page</p>
          <ol className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
            {sections.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="text-purple hover:underline">
                  {i + 1}. {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="mt-10 space-y-10">
          {sections.map((s, i) => (
            <section key={s.id} id={s.id} className="scroll-mt-6">
              <h2 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
                {i + 1}. {s.title}
              </h2>
              <div className="legal-body mt-3 space-y-3 text-[15px] leading-7 text-ink-2 sm:text-base">
                {s.body}
              </div>
            </section>
          ))}
        </div>

        <footer className="mt-14 border-t border-line pt-6 text-sm text-ink-3">
          <p>
            Questions about this page? Email{" "}
            <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className="font-semibold text-purple hover:underline">
              {LEGAL_CONTACT_EMAIL}
            </a>
            .
          </p>
          <p className="mt-2">
            See also our{" "}
            <Link href={otherDoc.href} className="font-semibold text-purple hover:underline">
              {otherDoc.label}
            </Link>
            .
          </p>
        </footer>
      </main>
    </div>
  );
}

/** A bulleted list with the house styling. */
export function Bullets({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-1.5 pl-5 marker:text-ink-3">{children}</ul>;
}

/**
 * A point the business hasn't decided yet. Shown clearly so nobody mistakes
 * a draft for a final answer; every one of these must be replaced before the
 * page goes live.
 */
export function ToConfirm({ children }: { children: ReactNode }) {
  return (
    <mark className="rounded bg-gold/30 px-1 py-0.5 font-semibold text-ink">
      [To confirm: {children}]
    </mark>
  );
}
