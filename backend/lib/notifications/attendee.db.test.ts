/**
 * Phase 3 attendee notifications, end to end on a REAL database: the real
 * triggers record the event, the worker fans it out, and the right ticket
 * holders get the right bell entry and email.
 *
 * Skipped unless NOTIFICATIONS_DB_TEST_URL points at a throwaway database.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const URL = process.env.NOTIFICATIONS_DB_TEST_URL;

vi.mock("@/db", async () => {
  const { drizzle } = await import("drizzle-orm/postgres-js");
  const postgres = (await import("postgres")).default;
  const schema = await import("../../db/schema");
  const client = postgres(process.env.NOTIFICATIONS_DB_TEST_URL ?? "postgres://unused@127.0.0.1:1/x", {
    max: 6,
    prepare: false,
  });
  return { db: drizzle(client, { schema }), __client: client };
});

const mail: Array<{ to: string; subject: string }> = [];
const directEmails: string[] = [];
vi.mock("@/lib/email-service", async (importOriginal) => {
  const real = await importOriginal<typeof import("../email-service")>();
  return {
    ...real,
    sendEmailWithResult: async (o: { to: string; subject: string }) => {
      mail.push({ to: o.to, subject: o.subject });
      return { ok: true, status: 200, id: `re_${randomUUID()}` };
    },
    // The emails that existed before Phase 3: still sent, just not by the worker.
    sendEventDetailsChanged: async (o: { to: string }) => {
      directEmails.push(`changed:${o.to}`);
      return true;
    },
    sendEventCancelled: async (o: { to: string }) => {
      directEmails.push(`cancelled:${o.to}`);
      return true;
    },
  };
});
vi.mock("@/lib/ticket-email", () => ({ sendTicketsForOrder: async () => {} }));

describe.skipIf(!URL)("attendee notifications", () => {
  let sql: import("postgres").Sql;
  let worker: typeof import("./worker");
  let attendee: typeof import("./attendee");
  let recipients: typeof import("./recipients");
  let finalize: typeof import("../finalize-order");
  let notifyChange: typeof import("../notify-change");
  let cancel: typeof import("../cancel-event");

  const P: Record<string, { id: string; email: string }> = {};
  const guestOnly = `guest-${randomUUID()}@example.test`;
  let org: string, event: string, tier: string, uni: string;
  const extraEvents: string[] = [];
  const budgetBefore = process.env.NOTIFICATIONS_EMAIL_DAILY_BUDGET;

  const inbox = async (who: string, type?: string) =>
    sql`SELECT type, category, title, body, url FROM notifications
        WHERE user_id = ${P[who].id} ${type ? sql`AND type = ${type}` : sql``} ORDER BY created_at`;

  /** A paid order with `qty` tickets, straight into the database. */
  async function paidOrder(opts: { buyer?: string; email: string; qty?: number; ticketStatus?: string }) {
    const qty = opts.qty ?? 1;
    const [o] = await sql`
      INSERT INTO orders (event_id, buyer_id, email, phone, subtotal, fees, total, status, platform_fee_paid_by)
      VALUES (${event}, ${opts.buyer ? P[opts.buyer].id : null}, ${opts.email}, '0800', ${1500 * qty}, 0, ${1500 * qty}, 'paid', 'organizer')
      RETURNING id`;
    for (let i = 0; i < qty; i += 1) {
      await sql`INSERT INTO tickets (order_id, event_id, ticket_type_id, attendee_name, attendee_email, qr_token, status)
                VALUES (${o.id}, ${event}, ${tier}, 'Holder', ${opts.email}, ${randomUUID()}, ${opts.ticketStatus ?? "valid"})`;
    }
    return o.id as string;
  }

  async function newEvent(title: string, opts: { universityId?: string | null; startsIn?: string } = {}) {
    const [e] = await sql`
      INSERT INTO events (organization_id, title, slug, start_datetime, end_datetime, status, visibility, university_id, venue_name, city)
      VALUES (${org}, ${title}, ${"a-" + randomUUID()}, now() + ${opts.startsIn ?? "3 days"}::interval,
              now() + ${opts.startsIn ?? "3 days"}::interval + interval '4 hours', 'published', 'public',
              ${opts.universityId ?? null}, 'Main Hall', 'Calabar')
      RETURNING id`;
    extraEvents.push(e.id);
    return e.id as string;
  }

  beforeAll(async () => {
    process.env.NOTIFICATIONS_ENABLED = "true";
    process.env.NOTIFICATIONS_EMAIL_ENABLED = "true";
    const mod = (await import("@/db")) as unknown as { __client: import("postgres").Sql };
    sql = mod.__client;
    worker = await import("./worker");
    attendee = await import("./attendee");
    recipients = await import("./recipients");
    finalize = await import("../finalize-order");
    notifyChange = await import("../notify-change");
    cancel = await import("../cancel-event");

    const [u] = await sql`INSERT INTO universities (name, short_name, slug) VALUES ('Attendee University', 'AU', ${"au-" + randomUUID()}) RETURNING id`;
    uni = u.id;

    // ada: bought while signed in. bola: an old guest order, and has since
    // confirmed that email on her account. chidi: a guest order whose email
    // has an account that never confirmed it. dayo: refunded.
    for (const [name, verified, school] of [
      ["owner", true, null],
      ["ada", true, null],
      ["bola", true, uni],
      ["chidi", false, null],
      ["dayo", true, null],
      ["student", true, uni],
    ] as const) {
      const email = `${name}-${randomUUID()}@example.test`;
      const [row] = await sql`
        INSERT INTO users (email, first_name, last_name, email_verified, university_id)
        VALUES (${email}, ${name}, 'Test', ${verified ? sql`now()` : null}, ${school})
        RETURNING id`;
      P[name] = { id: row.id, email };
    }

    const [o] = await sql`INSERT INTO organizations (name, slug, owner_id, bank_name, bank_account_name, bank_account_number)
                          VALUES ('Attendee Org', ${"a-" + randomUUID()}, ${P.owner.id}, 'Test Bank', 'Owner', '0123456789')
                          RETURNING id`;
    org = o.id;
    // 22 hours away: inside the reminder window (20 to 24 hours).
    const [e] = await sql`INSERT INTO events (organization_id, title, slug, start_datetime, end_datetime, status, venue_name, city)
                          VALUES (${org}, 'Campus Night', ${"a-" + randomUUID()}, now() + interval '22 hours', now() + interval '26 hours', 'published', 'Main Hall', 'Calabar')
                          RETURNING id`;
    event = e.id;
    const [t] = await sql`INSERT INTO ticket_types (event_id, name, price, quantity_total) VALUES (${event}, 'Regular', 1500, 100) RETURNING id`;
    tier = t.id;

    await paidOrder({ buyer: "ada", email: P.ada.email, qty: 2 });
    await paidOrder({ email: P.bola.email.toUpperCase() }); // case doesn't matter
    await paidOrder({ email: P.chidi.email });
    await paidOrder({ email: guestOnly });
    await paidOrder({ buyer: "dayo", email: P.dayo.email, ticketStatus: "refunded" });
  });

  beforeEach(async () => {
    await sql`DELETE FROM notification_delivery_attempts`;
    await sql`DELETE FROM notification_deliveries`;
    await sql`DELETE FROM notifications`;
    await sql`DELETE FROM notification_events`;
    await sql`DELETE FROM notification_preferences WHERE user_id IN ${sql(Object.values(P).map((p) => p.id))}`;
    mail.length = 0;
    directEmails.length = 0;
    process.env.NOTIFICATIONS_EMAIL_DAILY_BUDGET = budgetBefore;
  });

  afterAll(async () => {
    process.env.NOTIFICATIONS_EMAIL_DAILY_BUDGET = budgetBefore;
    const all = [event, ...extraEvents];
    await sql`DELETE FROM notification_events WHERE payload->>'eventId' IN ${sql(all)}`;
    await sql`DELETE FROM discovery_items WHERE event_id IN ${sql(all)}`;
    await sql`DELETE FROM event_updates WHERE event_id IN ${sql(all)}`;
    await sql`DELETE FROM payments WHERE order_id IN (SELECT id FROM orders WHERE event_id IN ${sql(all)})`;
    await sql`DELETE FROM tickets WHERE event_id IN ${sql(all)}`;
    await sql`DELETE FROM orders WHERE event_id IN ${sql(all)}`;
    await sql`DELETE FROM ticket_types WHERE event_id IN ${sql(all)}`;
    await sql`DELETE FROM events WHERE id IN ${sql(all)}`;
    await sql`DELETE FROM organizations WHERE id = ${org}`;
    for (const p of Object.values(P)) await sql`DELETE FROM users WHERE id = ${p.id}`;
    await sql`DELETE FROM universities WHERE id = ${uni}`;
  });

  it("finds ticket holders by the My events rule, one per person, a page at a time", async () => {
    const seen: Array<{ userId: string | null; email: string }> = [];
    let cursor: string | null = null;
    do {
      const page = await recipients.ticketHolders(event, recipients.LIVE_TICKETS, cursor, 2);
      seen.push(...page.holders);
      cursor = page.nextCursor;
    } while (cursor);

    const byUser = seen.filter((h) => h.userId).map((h) => h.userId);
    expect(byUser.sort()).toEqual([P.ada.id, P.bola.id].sort()); // ada once, despite 2 tickets
    // An unconfirmed account doesn't get someone's guest order; the email still counts.
    expect(seen.find((h) => h.email === P.chidi.email)?.userId).toBeNull();
    expect(seen.find((h) => h.email === guestOnly)?.userId).toBeNull();
    expect(seen.some((h) => h.email === P.dayo.email)).toBe(false); // refunded
    expect(seen).toHaveLength(4);
    expect(await recipients.countTicketHolders(event)).toBe(4);
  });

  it("tells the buyer their tickets are ready, next to the organiser's sale notice", async () => {
    const [o] = await sql`
      INSERT INTO orders (event_id, buyer_id, email, phone, subtotal, fees, total, status, platform_fee_paid_by, reservation_expires_at)
      VALUES (${event}, ${P.ada.id}, ${P.ada.email}, '0800', 1500, 0, 1500, 'pending', 'organizer', now() + interval '15 minutes')
      RETURNING id`;
    await sql`INSERT INTO tickets (order_id, event_id, ticket_type_id, attendee_name, attendee_email, qr_token, status)
              VALUES (${o.id}, ${event}, ${tier}, 'Ada', ${P.ada.email}, ${randomUUID()}, 'pending')`;
    await sql`UPDATE ticket_types SET quantity_reserved = quantity_reserved + 1 WHERE id = ${tier}`;
    const reference = `WD-A-${randomUUID()}`;
    await sql`INSERT INTO payments (order_id, provider, provider_reference, amount, status)
              VALUES (${o.id}, 'paystack', ${reference}, 1500, 'initialized')`;

    await finalize.finalizePaidOrder(reference);
    await worker.runWorker({ timeBudgetMs: 10_000 });

    expect(await inbox("ada", "order.paid")).toEqual([
      {
        type: "order.paid",
        category: "tickets",
        title: "Your ticket is ready · Campus Night",
        body: "1 × Regular. Your QR code is on My events and in your email.",
        url: "/my-events",
      },
    ]);
    expect((await inbox("owner", "order.paid"))[0]).toMatchObject({ category: "sales" });
    expect(mail).toHaveLength(0); // the ticket email goes out on its own, as before
  });

  it("puts a date or venue change in holders' bells, once, as well as the usual email", async () => {
    const changes = [{ label: "Venue", from: "Main Hall", to: "Great Hall" }];
    await notifyChange.notifyDetailsChanged(event, changes);
    await notifyChange.notifyDetailsChanged(event, changes); // saved twice
    await worker.runWorker({ timeBudgetMs: 10_000 });

    for (const who of ["ada", "bola"]) {
      expect(await inbox(who, "event.changed")).toEqual([
        {
          type: "event.changed",
          category: "event_changes",
          title: "Campus Night has changed",
          body: "Venue: now Great Hall. Tap to see the details.",
          url: expect.stringMatching(/^\/events\//),
        },
      ]);
    }
    for (const who of ["chidi", "dayo", "owner"]) expect(await inbox(who, "event.changed")).toHaveLength(0);
    expect(mail).toHaveLength(0); // no second email from the worker
    expect(directEmails.filter((e) => e.startsWith("changed:")).length).toBeGreaterThan(0);
  });

  it("schedules one reminder a day ahead, with email for everyone when it fits", async () => {
    const first = await attendee.scheduleReminders();
    expect(first.recorded).toBeGreaterThanOrEqual(1);
    const again = await attendee.scheduleReminders();
    expect(again.recorded).toBe(0); // the 2-minute timer never doubles it
    await worker.runWorker({ timeBudgetMs: 10_000 });

    for (const who of ["ada", "bola"]) {
      const [row] = await inbox(who, "event.reminder");
      expect(row).toMatchObject({ category: "reminders", title: "Tomorrow: Campus Night", url: "/my-events" });
      expect(row.body).toContain("Main Hall, Calabar");
    }
    const reminded = mail.filter((m) => m.subject.startsWith("Reminder: Campus Night"));
    expect(reminded.map((m) => m.to).sort()).toEqual(
      [P.ada.email, P.bola.email, P.chidi.email, guestOnly].sort()
    );
  });

  it("sends bell reminders only when the whole event doesn't fit in today's email allowance", async () => {
    process.env.NOTIFICATIONS_EMAIL_DAILY_BUDGET = "3"; // 4 holders
    await attendee.scheduleReminders();
    await worker.runWorker({ timeBudgetMs: 10_000 });
    expect(await inbox("ada", "event.reminder")).toHaveLength(1);
    expect(mail.filter((m) => m.subject.startsWith("Reminder: Campus Night"))).toHaveLength(0);
    expect(attendee.reminderEmailFits(4, 4)).toBe(true);
    expect(attendee.reminderEmailFits(5, 4)).toBe(false);
    expect(attendee.reminderEmailFits(0, 70)).toBe(false);
  });

  it("follows the event when it moves, and respects someone switching reminder emails off", async () => {
    await attendee.scheduleReminders(); // for the current time
    await sql`UPDATE events SET start_datetime = start_datetime + interval '1 hour' WHERE id = ${event}`;
    await sql`INSERT INTO notification_preferences (user_id, category, channel, enabled) VALUES (${P.ada.id}, 'reminders', 'email', false)`;
    try {
      await attendee.scheduleReminders(); // for the new time
      await worker.runWorker({ timeBudgetMs: 10_000 });
      // Only the new time's reminder arrives; the old one is dropped.
      expect(await inbox("bola", "event.reminder")).toHaveLength(1);
      const to = mail.filter((m) => m.subject.startsWith("Reminder: Campus Night")).map((m) => m.to);
      expect(to).toContain(P.bola.email);
      expect(to).not.toContain(P.ada.email);
      expect(await inbox("ada", "event.reminder")).toHaveLength(1); // still in her bell
    } finally {
      await sql`UPDATE events SET start_datetime = start_datetime - interval '1 hour' WHERE id = ${event}`;
    }
  });

  it("passes on up to 3 organiser updates a day, in the bell (email only if switched on)", async () => {
    await sql`INSERT INTO notification_preferences (user_id, category, channel, enabled) VALUES (${P.bola.id}, 'announcements', 'email', true)`;
    const results: boolean[] = [];
    for (const body of ["Doors open at 7", "Bring your ID", "Dress code: white", "Parking is full"]) {
      const [u] = await sql`INSERT INTO event_updates (event_id, author_id, body) VALUES (${event}, ${P.owner.id}, ${body}) RETURNING id`;
      results.push((await attendee.recordEventUpdate(event, u.id)).notified);
    }
    expect(results).toEqual([true, true, true, false]);
    await worker.runWorker({ timeBudgetMs: 10_000 });

    const ada = await inbox("ada", "event.update");
    expect(ada.map((r) => r.body)).toEqual(["Doors open at 7", "Bring your ID", "Dress code: white"]);
    expect(ada[0]).toMatchObject({ category: "announcements", title: "Update · Campus Night" });
    // Emails are off by default; bola switched them on.
    const updateMail = mail.filter((m) => m.subject === "Campus Night: an update from the organiser");
    expect(updateMail.map((m) => m.to)).toEqual([P.bola.email, P.bola.email, P.bola.email]);
  });

  it("bundles new events once a day, own school first, without announcing what was already there", async () => {
    await sql`DELETE FROM notification_settings WHERE key = 'discovery_since'`;
    await sql`DELETE FROM discovery_items`;

    // The first run only takes note of what's already listed.
    const seed = await attendee.recordDiscovery();
    expect(seed.seeded).toBeGreaterThanOrEqual(1);
    expect(seed.bundled).toBe(0);

    const elsewhere = await newEvent("Freshers Night");
    const atSchool = await newEvent("AU Tech Summit", { universityId: uni, startsIn: "5 days" });
    const run = await attendee.recordDiscovery();
    expect(run).toMatchObject({ listed: 2, bundled: 2 });
    await worker.runWorker({ timeBudgetMs: 10_000 });

    const [student] = await inbox("student", "discovery.daily");
    expect(student).toMatchObject({
      category: "discovery",
      title: "2 new events, 1 at your school",
      body: "AU Tech Summit and Freshers Night",
      url: "/discover",
    });
    const [ada] = await inbox("ada", "discovery.daily");
    expect(ada).toMatchObject({ title: "2 new events on Wetin Dey", body: "Freshers Night and AU Tech Summit" });
    expect(mail).toHaveLength(0); // the bundle is bell only

    // The 10:30 backup run: something listed since waits for tomorrow's.
    const late = await newEvent("Late Listing");
    const backup = await attendee.recordDiscovery();
    expect(backup).toMatchObject({ listed: 1, bundled: 0 });
    const [waiting] = await sql`SELECT bundled_at FROM discovery_items WHERE event_id = ${late}`;
    expect(waiting.bundled_at).toBeNull();
    const [done] = await sql`SELECT bundled_at FROM discovery_items WHERE event_id = ${atSchool}`;
    expect(done.bundled_at).not.toBeNull();
    expect(elsewhere).toBeTruthy();
  });

  it("sends the Monday email only to people who switched it on, with up to 5 events", async () => {
    await sql`INSERT INTO notification_preferences (user_id, category, channel, enabled) VALUES (${P.student.id}, 'discovery', 'email', true)`;
    const monday = new Date("2026-11-30T07:00:00Z"); // 8 AM Lagos, a Monday
    const run = await attendee.recordDiscovery(monday);
    expect(run.weekly).toBe(true);
    // Due at 9 AM Lagos: make it due now for the test.
    await sql`UPDATE notification_events SET available_at = now() WHERE type = 'discovery.weekly'`;
    await worker.runWorker({ timeBudgetMs: 10_000 });

    const weekly = mail.filter((m) => m.subject.startsWith("This week"));
    expect(weekly.map((m) => m.to)).toEqual([P.student.email]);
    const [row] = await sql`SELECT available_at FROM notification_events WHERE type = 'discovery.weekly' LIMIT 1`;
    expect(row).toBeTruthy();
    expect(attendee.ownSchoolFirst(
      [
        { title: "B", universityId: null, startDatetime: new Date(1) },
        { title: "A", universityId: "u", startDatetime: new Date(2) },
      ],
      "u"
    ).map((e) => e.title)).toEqual(["A", "B"]);
  });

  it("tells every holder in the bell when the event is cancelled (it can't be switched off)", async () => {
    await sql`INSERT INTO notification_preferences (user_id, category, channel, enabled) VALUES (${P.ada.id}, 'event_changes', 'in_app', false)`;
    await cancel.cancelEvent(event, "Venue flooded");
    await worker.runWorker({ timeBudgetMs: 10_000 });

    for (const who of ["ada", "bola"]) {
      expect(await inbox(who, "event.cancelled")).toEqual([
        {
          type: "event.cancelled",
          category: "event_changes",
          title: "Campus Night has been cancelled",
          body: 'The organiser called it off: "Venue flooded". Check your email for what happens next.',
          url: expect.stringMatching(/^\/events\//),
        },
      ]);
    }
    expect(await inbox("dayo", "event.cancelled")).toHaveLength(0);
    expect(mail).toHaveLength(0); // cancellation emails go out from cancel-event.ts, as before
    expect(directEmails.some((e) => e.startsWith("cancelled:"))).toBe(true);
    // And no reminder for a cancelled event.
    expect((await attendee.scheduleReminders()).recorded).toBe(0);
  });
});
