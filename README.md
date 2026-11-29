# Wetin Dey

University event discovery and ticketing for the Nigerian campus market.

Students find what's happening around them; organisers sell tickets, take money
out, and run the door. Ticketing is the infrastructure — the product is the
discovery and community layer on top of it.

Formerly "Ticket Buddy"; you will still find that name in older commits and in
one or two asset filenames.

---

## Project layout

Application code is separated by responsibility:

```text
frontend/
  src/          # App Router pages, layouts, styles, client code, and Proxy
  components/   # reusable UI components
  public/       # static browser assets
  package.json  # Next.js application commands
backend/
  auth.ts       # Auth.js configuration
  package.json  # backend package dependencies
  db/           # Drizzle client and database schema
  lib/          # server-side domain logic and tests
  migrations/   # reviewed SQL migrations
  scripts/      # database migration and diagnostic utilities
```

`frontend/` is the Next.js project root, so its `src/` and `public/` folders
belong there. The repository root contains neither folder; run the root npm
scripts to work with the frontend.

---

## Stack

| | |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack) |
| UI | React 19, Tailwind v4 |
| Database | Neon Postgres via Drizzle ORM |
| Auth | Auth.js v5 (beta), JWT sessions, credentials + Google |
| Payments | Paystack (legacy Monnify transactions remain supported) |
| Email | Resend (or SMTP/SendGrid — see `EMAIL_PROVIDER`) |
| File storage | Vercel Blob |
| Tests | Vitest |

Route params are `Promise<{...}>` — this is Next 16, not 15.

---

## Running it

```bash
npm install
cp .env.example frontend/.env.local   # then fill it in — see below
npm run dev
```

This is an npm workspace. Install dependencies from the repository root so
both `frontend` and `backend` resolve the shared packages from one
root-level `node_modules` directory.

### Environment

`frontend/.env.local` is gitignored and has never been committed. You need your own.

**Required to boot:**

| Variable | What it is |
|---|---|
| `DATABASE_URL` | Neon Postgres connection string |
| `AUTH_SECRET` | Any long random string (`openssl rand -base64 32`) |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` in dev; the real origin in production |

**Required for the parts that matter:**

| Variable | What breaks without it |
|---|---|
| `PAYSTACK_SECRET_KEY` | Hosted checkout, transaction verification, refunds, and webhook validation |
| `RESEND_API_KEY` + `EMAIL_FROM` | Tickets, QR codes, all notifications |
| Vercel Blob connection (`BLOB_STORE_ID` + Vercel-managed OIDC) or `BLOB_READ_WRITE_TOKEN` | Image uploads (cover art, logos, sponsors) |
| `ADMIN_EMAILS` | Comma-separated. Who can reach `/admin` |

**Optional:** `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` (Google sign-in),
`NEXT_PUBLIC_SUPPORT_EMAIL`, `EMAIL_PROVIDER` with `SMTP_*` or
`SENDGRID_API_KEY` if you'd rather not use Resend.

### Paystack setup and webhook

Set `PAYSTACK_SECRET_KEY` to a test key for development and a live key for
production. No public key is needed: checkout is initialized server-side and
buyers are redirected to Paystack-hosted checkout. Configure Paystack to pass
transaction charges to customers so the fee estimate shown before checkout is
consistent with the actual charge. Paystack fees vary by account and payment
method; the exact verified fee is reported as buyer-paid and is not deducted
from organiser proceeds.

Point Paystack transaction notifications at `POST /api/webhooks/paystack`.
The webhook validates the `x-paystack-signature` HMAC-SHA512 header with
`PAYSTACK_SECRET_KEY`; payment notifications are also verified server-to-server
before tickets are issued. The buyer's return to the site also verifies
directly, so a dropped webhook does not leave a successful payment unfulfilled.
Fulfilment uses a conditional database update so the browser and webhook
cannot issue duplicate tickets.

The legacy `POST /api/webhooks/monnify` endpoint and Monnify verification/refund
support remain for transactions created before the switch. Monnify refunds
require the merchant refund API to be enabled and currently support
account-transfer transactions only; they remain pending until Monnify confirms
success. Keep the old Monnify credentials configured only if historical
transactions still need to be verified or refunded.

### Paystack settlements (what organisers can withdraw)

A `charge.success` webhook means the buyer paid Paystack. It does **not** mean
Paystack has paid Wetin Dey. Paystack pays out in batches ("settlements") and
sends no webhook when it does, so `payments.settled_at` (migration 0022) is
filled by asking the Settlements API which transactions each successful
settlement contained (`backend/lib/paystack-settlements.ts`). Only settled
money will count towards an organiser's withdrawable balance.

Order of operations, and it matters:

1. `npm run settlements:dry-run` — read-only. Uses a READ ONLY database
   transaction and only GET requests to Paystack, and prints what would be
   marked settled and anything that does not match. Add
   `-- --json report.json` for the full list. Works before migration 0022.
2. Apply `backend/migrations/0022_payment_settlement.sql`.
3. Only after the dry run has been reviewed, set `SETTLEMENT_SYNC_ENABLED=true`.
   Until then every sync, scheduled or manual, refuses to write.

A payment is marked settled only if it is a Paystack payment recorded here as
successful, its reference is in exactly one successful settlement, the
amounts agree, and it has no settled date yet. Running the sync again is
harmless. Legacy Monnify payments are never marked: the dry run reports
their count and value separately.

### Payout requests

An organiser asks for money on `/dashboard/finance`; admins act on it via
`/api/admin/payouts` (`payouts.view` to see, `payouts.manage` to act —
Super Admin only for now). Statuses: pending → approved → processing → paid,
plus failed (money stays held; retry or reject) and rejected (reason
required, shown to the organiser). Approving never marks anything paid:
paid needs the bank transfer reference, unique across payouts. Every step is
written to `payout_events` with who and when. Rules: `lib/payout-lifecycle.ts`;
locking and writes: `lib/payout-requests.ts`. Requires migrations 0023 then
0024. Nothing here moves money — transfers are made by hand.

The schedule lives in `vercel.json` (one copy at the repo root and one in
`frontend/`, identical — Vercel reads whichever folder is the project's Root
Directory and ignores the other). It runs once a day at 10:00 UTC, the most
Vercel's Hobby plan allows: anything more frequent fails the deployment, and
Hobby may fire it any time within that hour. The admin "Refresh from
Paystack" button covers the gaps.

`GET /api/cron/settlements` is the scheduled entry point (needs `CRON_SECRET`);
`POST /api/admin/payouts/sync-settlements` is the manual one (super admin,
dry run unless `{"mode":"write"}`).

---

## Migrations — read this before touching the database

**There is no `drizzle-kit migrate` or `push` in this project, deliberately.**

`migrate` replays from a journal this repo doesn't keep (the early migrations
were applied by hand), and `push` diffs the live database against `schema.ts`
and decides for itself what to run. Neither is acceptable against a database
holding real orders.

Instead: migrations are **hand-written SQL** in `backend/migrations/`, applied one at a
time by a script that runs exactly the reviewed text and nothing else.

```bash
npm run db:migrate -- backend/migrations/0014_monnify_payments.sql
npm run db:migrate -- backend/migrations/0015_paystack_checkout.sql
npm run db:migrate -- backend/migrations/0016_owner_crm_and_admin_archive.sql
npm run db:migrate -- backend/migrations/0017_early_bird_pricing.sql
npm run db:migrate -- backend/migrations/0018_platform_admin_rbac.sql
npm run db:migrate -- backend/migrations/0019_ticket_price_history.sql
npm run db:migrate -- backend/migrations/0020_event_visibility.sql
npm run db:migrate -- backend/migrations/0021_promo_code_tiers.sql
npm run db:migrate -- backend/migrations/0022_payment_settlement.sql
npm run db:migrate -- backend/migrations/0023_payout_statuses.sql
npm run db:migrate -- backend/migrations/0024_payout_management.sql
npm run db:migrate -- backend/migrations/0025_notifications.sql
npm run db:migrate -- backend/migrations/0026_organization_setup.sql
```

Apply a migration to staging and check the Preview **before** production,
and to production **before** merging the code that uses it.

Every migration is written to be safe to run twice — `IF NOT EXISTS`
throughout, `DO $$ ... EXCEPTION WHEN duplicate_object` around new enum types.

To find out what the database actually has:

```bash
npm run db:check
```

It reads `information_schema`, writes nothing, and prints OK / NOT RUN /
PARTIAL per migration, naming the missing column or table and the command to
fix it. **Run it after pulling.** `tsc` passing only proves the code agrees
with `schema.ts`; it says nothing about what Postgres has.

When you add a migration, add its markers to the `EXPECT` list in
`backend/scripts/check-schema.mjs`.

### Provisioning additional platform administrators

The existing comma-separated `ADMIN_EMAILS` allowlist remains a trusted
Super Admin bootstrap path. Add the initial administrator's email to
`frontend/.env.local`, then create or reset their login from the IDE terminal:

```bash
npm run db:admin-account
```

The command prompts for the authorized email and name, then asks for the
password without echoing it to the terminal. It hashes the password and saves
the account to the existing `users` table in Neon; it never stores plaintext
passwords. The email must already appear in `ADMIN_EMAILS`. Sign in at
`/admin` with those credentials. This initial allowlist-based setup does not
require migrations.

The database role-assignment command is an optional next step after applying
migration 0018. It can assign the existing account a role such as
`super_admin`, `admin`, `finance_admin`, `event_moderator`, or `support_admin`.
Public signup never grants platform-admin access. Granular permissions are
available through `hasAdminPermission()` as admin endpoints are migrated.

The SQL files carry the reasoning for each decision in comments. They are
worth reading before changing the tables they touch — several of them explain
a choice that looks wrong until you know what went wrong before it.

---

## Checks

```bash
npm test            # vitest
npm run typecheck   # tsc --noEmit
npm run lint
npm run db:check
```

`next dev` transpiles without type-checking, so **a page rendering cleanly
proves syntax and nothing else.** Run `typecheck` before you believe anything.

The payout tests in `backend/lib/*.db.test.ts` need a real Postgres and are
skipped unless `PAYOUT_DB_TEST_URL` is set. Point it only at a throwaway
database with the schema and migrations 0022–0024 applied — never production
or shared staging: the tests create and delete their own rows. They prove the
row locks (two simultaneous withdrawals, two admins acting at once), the
unique transfer reference and the settlement sync's writes.

---

## Where the real decisions live

Most of this codebase is ordinary. These files are not, and each one explains
itself at the top:

| File | Why it's worth reading |
|---|---|
| `backend/lib/fees.ts` | Platform fee and organiser earnings; provider fees come from verified payment data |
| `backend/lib/permissions.ts` | Four assignable roles plus an orthogonal "can see the money" switch, and why it isn't six roles |
| `backend/lib/earnings.ts` | The single source of truth for what an organisation is owed. Documents one known simplification in the organiser's favour |
| `backend/lib/registration.ts` | Custom checkout questions. Built around "a bad answer must never cost a sale that isn't the buyer's fault" |
| `backend/lib/notify-change.ts` | What counts as a change worth emailing ticket-holders about — and why a provisional date never leaks into an inbox |
| `backend/lib/promo.ts` | Discount vs refer-to-earn: identical at checkout, opposite in the ledger |
| `backend/lib/media.ts` | YouTube URL parsing, and `isSafeHttpUrl` — the check that `z.string().url()` is not |
| `backend/lib/cancel-event.ts` | Split in two on purpose: telling people is urgent and reversible, moving money is neither |
| `backend/lib/checkout-rules.ts` | Who may buy what, when: sale windows in the event's time zone, paused and sold-out tiers. Messages never reveal stock counts |
| `backend/lib/inventory.ts` | Seat holds while a buyer pays, and what happens when a payment lands after the hold ran out (re-hold if seats remain, otherwise manual review — never oversell) |
| `backend/lib/authz.ts` + `backend/lib/organiser-setup.ts` | Who counts as an organiser. Only OWNER memberships make an organisation "yours"; door crew are sent to the scanner until they set up to host |
| `backend/lib/password-reset.ts` | Reset links with no table: signed, one hour, and single-use because they carry a fingerprint of the current password |
| `backend/lib/event-time.ts` | Event dates and times printed on the server go through here, on the event's clock. The server runs on UTC |
| `src/app/globals.css` | The theming. CSS custom properties resolve where **declared**, not where used — the `.wd-night` block re-declares the compat names for that reason |

### Old addresses

`frontend/next.config.ts` keeps old and alternative addresses working:
`/organizer/*` (US spelling), `/my-tickets`, `/tickets` and `/home` each send
the visitor to the page that does that job now. `/events` (the old browse
page) and `/organiser/dashboard` redirect from their own small pages. Event
links — `/events/[slug]` and the short `/e/[slug]` — are permanent and must
never change.

### Two conventions worth knowing

**Snapshot, don't join, for anything that records what happened.** A payout
copies the bank details it was requested against. A registration answer copies
the question label it was asked under. An order stores the discount and
commission in naira. In every case the configuration can change tomorrow and
the record must not change with it.

**URLs are scheme-checked, not just parse-checked.** `z.string().url()`
accepts `javascript:alert(1)`. Every URL field goes through `isSafeHttpUrl`
on the way in, and every render site calls `safeHttpUrl()` on the way out.

---

## What isn't built

Stated plainly so nobody discovers it in production:

- **A password reset doesn't sign out other devices.** Sessions are signed
  cookies that last up to 30 days, and nothing checks them against the
  database. Signing everyone out after a reset needs a small migration (a
  "password changed at" column) and a check on each request.

- **Payouts don't move money.** A withdrawal request queues a row for a human
  to action. There is no bank transfer integration.
- **Promoter commissions are a record, not a payment.** The codes screen shows
  what an organiser owes; it is not deducted from their balance and we do not
  pay promoters.
- **Refunds retained on a buyer's change of mind** aren't deducted in
  `earnings.ts` — about ₦125 on a ₦5,000 ticket, always in the organiser's
  favour. Doing it properly needs a `kind` column on `refunds`. Documented
  in-file.
- **A provisional date is real data nobody is meant to see.** Anything that
  displays a date must check `dateTbd` first. Three places do: the event page,
  the cards, and the change-notification email.
- **`organizations.fee_percent`** exists in the schema and nothing reads it.
  `PLATFORM_FEE_RATE` in `backend/lib/fees.ts` is the only source of truth. Wire
  one up or drop the other; don't add a third.
