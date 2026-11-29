/**
 * Phase 3 notifications: attendees.
 *
 *   event.changed     the date, time or venue moved          bell (emails already go)
 *   event.cancelled   the event was called off               bell (emails already go)
 *   event.reminder    24 hours before it starts              bell + email when it fits
 *   event.update      an organiser posted an update          bell, email if switched on
 *   discovery.daily   new events, once a day                 bell
 *   discovery.weekly  Monday 9 AM round-up                   email, opt-in only
 *
 * "Your tickets are ready" rides on the existing order.paid / order.confirmed
 * events (handlers.ts), next to the organiser's sale notice.
 *
 * Who holds tickets follows one rule everywhere (recipients.ticketHolders):
 * the buyer's account, or for an old guest order, the account that has
 * confirmed that email address.
 *
 * Emails for changes and cancellations are still sent by notify-change.ts and
 * cancel-event.ts, exactly as before; these handlers only add the bell entry,
 * so nobody ever gets two emails about the same thing.
 */
import { and, eq, gt, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { discoveryItems, events, notificationSettings } from "@/db/schema";
import { appUrl } from "@/lib/app-url";
import { formatEventTime } from "@/lib/event-time";
import { publicListingWhere } from "@/lib/event-visibility";
import { nonEssentialEmailDailyBudget, startOfLagosDay } from "./config";
import { hasEvent, recordEvent, type Executor } from "./outbox";
import { eventKey } from "./dedupe";
import { LIVE_TICKETS, countTicketHolders, ticketHolders, type Holder } from "./recipients";
import { registerHandler, type EventRow, type HandlerResult, type Recipient } from "./registry";
import { renderEmail } from "./templates";

const none: HandlerResult = { recipients: [] };
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

// ── Shared ────────────────────────────────────────────────────────────────

type EventInfo = {
  id: string;
  title: string;
  slug: string;
  status: string;
  archivedAt: Date | null;
  startDatetime: Date | null;
  timeZone: string | null;
  dateTbd: boolean;
  venueName: string | null;
  venueTbd: boolean;
  city: string | null;
};

async function loadEvent(eventId: string): Promise<EventInfo | null> {
  const [row] = await db
    .select({
      id: events.id,
      title: events.title,
      slug: events.slug,
      status: events.status,
      archivedAt: events.archivedAt,
      startDatetime: events.startDatetime,
      timeZone: events.timeZone,
      dateTbd: events.dateTbd,
      venueName: events.venueName,
      venueTbd: events.venueTbd,
      city: events.city,
    })
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);
  return (row as EventInfo | undefined) ?? null;
}

/** "Sat 29 Nov, 7:00 pm" on the event's own clock. */
export function eventWhen(event: Pick<EventInfo, "startDatetime" | "timeZone" | "dateTbd">): string | null {
  if (event.dateTbd || !event.startDatetime) return null;
  return formatEventTime(event.startDatetime, event.timeZone, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function eventWhere(event: Pick<EventInfo, "venueName" | "venueTbd" | "city">): string | null {
  if (event.venueTbd) return "Venue to be announced";
  return [event.venueName, event.city].filter(Boolean).join(", ") || null;
}

const eventPath = (slug: string) => `/events/${slug}`;

/** One recipient per holder: the bell for account holders, email when given. */
function toRecipients(
  holders: Holder[],
  category: Recipient["category"],
  inApp: Recipient["inApp"],
  emailContent: Recipient["emailContent"],
  essential = false
): Recipient[] {
  return holders
    .map((h) => ({
      userId: h.userId,
      email: h.email,
      category,
      essential,
      inApp: h.userId ? inApp : null,
      emailContent: emailContent ?? null,
    }))
    .filter((r) => r.inApp || r.emailContent);
}

// ── Event changed / cancelled (bell only) ────────────────────────────────

export type ChangeLine = { label: string; from: string; to: string };

/** Short words for the bell: "Starts and venue changed". */
export function changeSummary(changes: ChangeLine[]): string {
  const labels = [...new Set(changes.map((c) => c.label.toLowerCase()))];
  if (labels.length === 0) return "Some details changed";
  const joined =
    labels.length === 1
      ? labels[0]
      : `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
  const text = `${joined.charAt(0).toUpperCase()}${joined.slice(1)} changed`;
  return text.replace(/^Starts changed/, "Start time changed").replace(/^Ends changed/, "End time changed");
}

const eventChanged = {
  async resolve(row: EventRow, cursor: string | null, pageSize: number): Promise<HandlerResult> {
    const eventId = str(row.payload.eventId);
    if (!eventId) return none;
    const event = await loadEvent(eventId);
    if (!event || event.status !== "published") return none;
    const changes = Array.isArray(row.payload.changes) ? (row.payload.changes as ChangeLine[]) : [];
    const first = changes[0];
    const { holders, nextCursor } = await ticketHolders(eventId, LIVE_TICKETS, cursor, pageSize);
    return {
      nextCursor,
      recipients: toRecipients(
        holders,
        "event_changes",
        {
          title: `${event.title} has changed`,
          body:
            changes.length === 1 && first
              ? `${first.label}: now ${first.to}. Tap to see the details.`
              : `${changeSummary(changes)}. Tap to see the new details.`,
          url: eventPath(event.slug),
          data: { eventId },
        },
        null
      ),
    };
  },
};

const eventCancelled = {
  async resolve(row: EventRow, cursor: string | null, pageSize: number): Promise<HandlerResult> {
    const eventId = str(row.payload.eventId);
    if (!eventId) return none;
    const event = await loadEvent(eventId);
    if (!event || event.status !== "cancelled") return none;
    const reason = str(row.payload.reason);
    // Their tickets were just voided, so "holding" here means cancelled ones.
    const { holders, nextCursor } = await ticketHolders(
      eventId,
      ["cancelled", ...LIVE_TICKETS],
      cursor,
      pageSize
    );
    return {
      nextCursor,
      recipients: toRecipients(
        holders,
        "event_changes",
        {
          title: `${event.title} has been cancelled`,
          body: reason
            ? `The organiser called it off: "${reason.slice(0, 140)}". Check your email for what happens next.`
            : "The organiser called it off. Check your email for what happens next.",
          url: eventPath(event.slug),
          data: { eventId },
        },
        null,
        true
      ),
    };
  },
};

/** Called by notify-change.ts after an organiser moves the date, time or venue. */
export async function recordEventChanged(
  executor: Executor,
  eventId: string,
  changes: ChangeLine[],
  version: string
): Promise<void> {
  await recordEvent(executor, {
    type: "event.changed",
    key: [eventId, version],
    payload: { eventId, changes: changes.slice(0, 6) },
  });
}

// ── 24-hour reminders ────────────────────────────────────────────────────

/**
 * Reminders go out when an event is between 20 and 24 hours away, so a
 * missed run or two never loses one. The key includes the start time: move
 * the event and the reminder follows the new time, and the old one (if it
 * hasn't gone yet) is dropped by the handler because it no longer matches.
 */
export const REMINDER_LEAD_HOURS = 24;
export const REMINDER_WINDOW_HOURS = 4;

/** Emails queued but not yet sent, that will come off today's allowance. */
async function queuedNonEssentialEmails(): Promise<number> {
  const rows = (await db.execute(sql`
    SELECT count(*)::int AS count FROM notification_deliveries
    WHERE channel = 'email' AND NOT essential AND status IN ('pending', 'processing')`)) as unknown as Array<{
    count: number;
  }>;
  return rows[0]?.count ?? 0;
}

async function emailsSentSince(from: Date): Promise<number> {
  const rows = (await db.execute(sql`
    SELECT count(*)::int AS count FROM notification_deliveries
    WHERE channel = 'email' AND status = 'sent'
      AND sent_at >= (${from.toISOString()}::timestamptz AT TIME ZONE 'UTC')`)) as unknown as Array<{
    count: number;
  }>;
  return rows[0]?.count ?? 0;
}

/**
 * Email reminders only when EVERY holder's email fits in what's left of
 * today's allowance; otherwise the whole event gets bell reminders only.
 * Nobody gets half an event reminded by email.
 */
export function reminderEmailFits(holders: number, allowanceLeft: number): boolean {
  return holders > 0 && holders <= allowanceLeft;
}

export type ReminderRun = { checked: number; recorded: number; withEmail: number };

export async function scheduleReminders(now: Date = new Date()): Promise<ReminderRun> {
  const from = new Date(now.getTime() + (REMINDER_LEAD_HOURS - REMINDER_WINDOW_HOURS) * HOUR_MS);
  const to = new Date(now.getTime() + REMINDER_LEAD_HOURS * HOUR_MS);
  const due = await db
    .select({ id: events.id, start: events.startDatetime })
    .from(events)
    .where(
      and(
        eq(events.status, "published"),
        isNull(events.archivedAt),
        eq(events.dateTbd, false),
        gt(events.startDatetime, from),
        lte(events.startDatetime, to)
      )
    );

  const run: ReminderRun = { checked: due.length, recorded: 0, withEmail: 0 };
  if (due.length === 0) return run;

  let allowanceLeft: number | null = null;
  for (const e of due) {
    if (!e.start) continue;
    const start = new Date(e.start).toISOString();
    const key = [e.id, start];
    if (await hasEvent(db, eventKey("event.reminder", ...key))) continue;

    const holders = await countTicketHolders(e.id);
    if (holders === 0) continue;
    if (allowanceLeft === null) {
      allowanceLeft = Math.max(
        0,
        nonEssentialEmailDailyBudget() -
          (await emailsSentSince(startOfLagosDay(now))) -
          (await queuedNonEssentialEmails())
      );
    }
    const email = reminderEmailFits(holders, allowanceLeft);
    const { recorded } = await recordEvent(db, {
      type: "event.reminder",
      key,
      payload: { eventId: e.id, start, email },
    });
    if (recorded) {
      run.recorded += 1;
      if (email) {
        run.withEmail += 1;
        allowanceLeft -= holders;
      }
    }
  }
  return run;
}

const eventReminder = {
  async resolve(row: EventRow, cursor: string | null, pageSize: number): Promise<HandlerResult> {
    const eventId = str(row.payload.eventId);
    if (!eventId) return none;
    const event = await loadEvent(eventId);
    if (!event || event.status !== "published" || event.archivedAt || !event.startDatetime) return none;
    // Moved since this reminder was scheduled: the new time gets its own.
    if (new Date(event.startDatetime).toISOString() !== str(row.payload.start)) return none;

    const when = eventWhen(event) ?? "soon";
    const where = eventWhere(event);
    const url = appUrl(eventPath(event.slug));
    const emailContent =
      row.payload.email === true
        ? {
            subject: `Reminder: ${event.title} is ${when}`,
            html: renderEmail({
              preheader: `${when}${where ? ` · ${where}` : ""}`,
              title: `${event.title} is tomorrow`,
              paragraphs: [
                `When: ${when}`,
                ...(where ? [`Where: ${where}`] : []),
                "Your QR code is in your ticket email and on My events. Have it ready at the door.",
              ],
              cta: { label: "See the event", url },
            }),
          }
        : null;

    const { holders, nextCursor } = await ticketHolders(eventId, LIVE_TICKETS, cursor, pageSize);
    return {
      nextCursor,
      recipients: toRecipients(
        holders,
        "reminders",
        {
          title: `Tomorrow: ${event.title}`,
          body: `${when}${where ? ` · ${where}` : ""}. Have your QR code ready.`,
          url: "/my-events",
          data: { eventId },
        },
        emailContent
      ),
    };
  },
};

// ── Organiser updates ────────────────────────────────────────────────────

/** At most this many updates per event per Lagos day reach anyone's bell. */
export const UPDATES_PER_DAY = 3;

/**
 * Called after an organiser posts an update. Returns whether it will notify
 * ticket holders: the 4th update of the day still appears on the event page,
 * it just doesn't ping anyone.
 */
export async function recordEventUpdate(
  eventId: string,
  updateId: string,
  now: Date = new Date()
): Promise<{ notified: boolean }> {
  const rows = (await db.execute(sql`
    SELECT count(*)::int AS count FROM notification_events
    WHERE type = 'event.update'
      AND payload->>'eventId' = ${eventId}
      AND created_at >= (${startOfLagosDay(now).toISOString()}::timestamptz AT TIME ZONE 'UTC')`)) as unknown as Array<{
    count: number;
  }>;
  if ((rows[0]?.count ?? 0) >= UPDATES_PER_DAY) return { notified: false };
  const { recorded } = await recordEvent(db, {
    type: "event.update",
    key: [updateId],
    payload: { eventId, updateId },
  });
  return { notified: recorded };
}

const eventUpdate = {
  async resolve(row: EventRow, cursor: string | null, pageSize: number): Promise<HandlerResult> {
    const eventId = str(row.payload.eventId);
    const updateId = str(row.payload.updateId);
    if (!eventId || !updateId) return none;
    const event = await loadEvent(eventId);
    if (!event || event.status !== "published") return none;
    const [update] = (await db.execute(
      sql`SELECT body FROM event_updates WHERE id = ${updateId} LIMIT 1`
    )) as unknown as Array<{ body: string }>;
    // Deleted before we got to it: nothing to say.
    if (!update?.body) return none;
    const text = update.body.trim();
    const short = text.length > 160 ? `${text.slice(0, 157)}…` : text;
    const url = appUrl(eventPath(event.slug));

    const { holders, nextCursor } = await ticketHolders(eventId, LIVE_TICKETS, cursor, pageSize);
    return {
      nextCursor,
      recipients: toRecipients(
        holders,
        "announcements",
        { title: `Update · ${event.title}`, body: short, url: eventPath(event.slug), data: { eventId, updateId } },
        {
          subject: `${event.title}: an update from the organiser`,
          html: renderEmail({
            preheader: short,
            title: `An update about ${event.title}`,
            paragraphs: text.split(/\n{2,}/).slice(0, 10),
            cta: { label: "Open the event", url },
            footnote: "You're getting this because you have tickets for this event.",
          }),
        }
      ),
    };
  },
};

// ── New events: daily bundle and Monday email ───────────────────────────

const lagosDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(d);
const lagosWeekday = (d: Date) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Lagos", weekday: "short" }).format(d);

type Listed = {
  id: string;
  title: string;
  slug: string;
  universityId: string | null;
  startDatetime: Date | null;
  timeZone: string | null;
  dateTbd: boolean;
};

/** Upcoming (or date-to-be-announced) and publicly listed. */
const upcomingListed = (now: Date) =>
  and(publicListingWhere(), or(eq(events.dateTbd, true), gt(events.startDatetime, now)));

async function listedEvents(ids: string[], now: Date): Promise<Listed[]> {
  if (ids.length === 0) return [];
  return db
    .select({
      id: events.id,
      title: events.title,
      slug: events.slug,
      universityId: events.universityId,
      startDatetime: events.startDatetime,
      timeZone: events.timeZone,
      dateTbd: events.dateTbd,
    })
    .from(events)
    .where(and(inArray(events.id, ids), upcomingListed(now)));
}

/** Their own university's events first, then the rest; soonest first within each. */
export function ownSchoolFirst<T extends { universityId: string | null; startDatetime: Date | null; title: string }>(
  list: T[],
  universityId: string | null
): T[] {
  const time = (e: T) => (e.startDatetime ? new Date(e.startDatetime).getTime() : Number.MAX_SAFE_INTEGER);
  return [...list].sort((a, b) => {
    const mineA = universityId && a.universityId === universityId ? 0 : 1;
    const mineB = universityId && b.universityId === universityId ? 0 : 1;
    return mineA - mineB || time(a) - time(b) || a.title.localeCompare(b.title);
  });
}

/** "Freshers Night, TEDx UniCross and 3 more" */
export function listTitles(titles: string[], shown = 3): string {
  const head = titles.slice(0, shown);
  const rest = titles.length - head.length;
  if (rest > 0) return `${head.join(", ")} and ${rest} more`;
  if (head.length <= 1) return head.join("");
  return `${head.slice(0, -1).join(", ")} and ${head[head.length - 1]}`;
}

const SINCE_KEY = "discovery_since";

export type DiscoveryRun = { seeded?: number; listed: number; bundled: number; weekly?: boolean };

/**
 * Once a day (the 8 AM run): note newly listed events, bundle the ones not
 * yet announced into one bell notification for everyone, and on Mondays
 * queue the 9 AM email for people who switched it on.
 *
 * The very first run only takes note of what's already listed, so launching
 * this doesn't announce every existing event as "new".
 */
export async function recordDiscovery(now: Date = new Date()): Promise<DiscoveryRun> {
  const date = lagosDate(now);
  const run: DiscoveryRun = { listed: 0, bundled: 0 };

  await db.transaction(async (tx) => {
    const [since] = await tx
      .select({ value: notificationSettings.value })
      .from(notificationSettings)
      .where(eq(notificationSettings.key, SINCE_KEY))
      .limit(1);

    const fresh = await tx.execute(sql`
      INSERT INTO discovery_items (event_id, university_id, campus_id, city, category, listed_at, bundled_at)
      SELECT e.id, e.university_id, e.campus_id, e.city, e.category, now() AT TIME ZONE 'UTC',
             ${since ? sql`NULL::timestamp` : sql`now() AT TIME ZONE 'UTC'`}
      FROM events e
      WHERE e.status = 'published' AND e.archived_at IS NULL AND e.visibility = 'public'
        AND (e.date_tbd OR e.start_datetime > (${now.toISOString()}::timestamptz AT TIME ZONE 'UTC'))
        AND NOT EXISTS (SELECT 1 FROM discovery_items d WHERE d.event_id = e.id)
      RETURNING event_id`);
    const freshCount = (fresh as unknown as unknown[]).length;

    if (!since) {
      run.seeded = freshCount;
      await tx
        .insert(notificationSettings)
        .values({ key: SINCE_KEY, value: now.toISOString() })
        .onConflictDoNothing();
      return;
    }
    run.listed = freshCount;

    const waiting = await tx
      .select({ eventId: discoveryItems.eventId })
      .from(discoveryItems)
      .where(isNull(discoveryItems.bundledAt));
    if (waiting.length === 0) return;

    const stillListed = await tx
      .select({ id: events.id })
      .from(events)
      .where(and(inArray(events.id, waiting.map((w) => w.eventId)), upcomingListed(now)));
    if (stillListed.length > 0) {
      const { recorded } = await recordEvent(tx, {
        type: "discovery.daily",
        key: [date],
        payload: { eventIds: stillListed.map((e) => e.id) },
      });
      // Today's bundle already went (the backup run later in the morning):
      // leave these waiting for tomorrow's instead of dropping them.
      if (!recorded) return;
      run.bundled = stillListed.length;
    }
    // Bundled now, or no longer listed/upcoming: either way, done with.
    await tx
      .update(discoveryItems)
      .set({ bundledAt: now })
      .where(inArray(discoveryItems.eventId, waiting.map((w) => w.eventId)));
  });

  if (lagosWeekday(now) === "Mon") {
    await recordEvent(db, {
      type: "discovery.weekly",
      key: [date],
      payload: {},
      // 9 AM Lagos; if this run is already past it, straight away.
      availableAt: new Date(startOfLagosDay(now).getTime() + 9 * HOUR_MS),
    });
    run.weekly = true;
  }
  return run;
}

type UserPage = { users: Array<{ id: string; email: string; universityId: string | null }>; nextCursor: string | null };

async function usersPage(cursor: string | null, pageSize: number, onlyEmailOptIn: boolean): Promise<UserPage> {
  const rows = (await db.execute(sql`
    SELECT u.id, u.email, u.university_id FROM users u
    WHERE (${cursor}::text IS NULL OR u.id::text > ${cursor}::text)
      ${
        onlyEmailOptIn
          ? sql`AND u.email_verified IS NOT NULL AND EXISTS (
                 SELECT 1 FROM notification_preferences p
                 WHERE p.user_id = u.id AND p.category = 'discovery' AND p.channel = 'email' AND p.enabled)`
          : sql``
      }
    ORDER BY u.id::text
    LIMIT ${pageSize + 1}`)) as unknown as Array<{ id: string; email: string; university_id: string | null }>;
  const page = rows.slice(0, pageSize);
  return {
    users: page.map((r) => ({ id: r.id, email: r.email, universityId: r.university_id })),
    nextCursor: rows.length > pageSize ? page[page.length - 1].id : null,
  };
}

const discoveryDaily = {
  async resolve(row: EventRow, cursor: string | null, pageSize: number): Promise<HandlerResult> {
    const ids = Array.isArray(row.payload.eventIds) ? (row.payload.eventIds as string[]) : [];
    const list = await listedEvents(ids, new Date());
    if (list.length === 0) return none;
    const { users: people, nextCursor } = await usersPage(cursor, pageSize, false);
    return {
      nextCursor,
      recipients: people.map((u) => {
        const ordered = ownSchoolFirst(list, u.universityId);
        const mine = u.universityId ? ordered.filter((e) => e.universityId === u.universityId).length : 0;
        const title =
          ordered.length === 1
            ? `New on Wetin Dey: ${ordered[0].title}`
            : mine > 0
              ? `${ordered.length} new events, ${mine} at your school`
              : `${ordered.length} new events on Wetin Dey`;
        return {
          userId: u.id,
          email: u.email,
          category: "discovery" as const,
          inApp: {
            title,
            body: listTitles(ordered.map((e) => e.title)),
            url: ordered.length === 1 ? eventPath(ordered[0].slug) : "/discover",
            data: { eventIds: ordered.map((e) => e.id) },
          },
        };
      }),
    };
  },
};

export const WEEKLY_EVENTS = 5;

const discoveryWeekly = {
  async resolve(row: EventRow, cursor: string | null, pageSize: number): Promise<HandlerResult> {
    const now = new Date();
    const week = await db
      .select({
        id: events.id,
        title: events.title,
        slug: events.slug,
        universityId: events.universityId,
        startDatetime: events.startDatetime,
        timeZone: events.timeZone,
        dateTbd: events.dateTbd,
      })
      .from(events)
      .where(
        and(
          publicListingWhere(),
          eq(events.dateTbd, false),
          gt(events.startDatetime, now),
          lte(events.startDatetime, new Date(now.getTime() + 7 * DAY_MS))
        )
      );
    // Nothing on this week: no email at all.
    if (week.length === 0) return none;

    const { users: people, nextCursor } = await usersPage(cursor, pageSize, true);
    return {
      nextCursor,
      recipients: people.map((u) => {
        const picks = ownSchoolFirst(week, u.universityId).slice(0, WEEKLY_EVENTS);
        const lines = picks.map((e) => `${e.title} · ${eventWhen(e) ?? "Date to be announced"}`);
        return {
          userId: u.id,
          email: u.email,
          category: "discovery" as const,
          emailContent: {
            subject: picks.length === 1 ? `This week: ${picks[0].title}` : `This week: ${picks.length} events worth knowing about`,
            html: renderEmail({
              preheader: listTitles(picks.map((e) => e.title)),
              title: "What's on this week",
              paragraphs: lines,
              cta: { label: "See them all", url: appUrl("/discover") },
            }),
          },
        };
      }),
    };
  },
};

export function registerAttendeeHandlers(): void {
  registerHandler("event.changed", eventChanged);
  registerHandler("event.cancelled", eventCancelled);
  registerHandler("event.reminder", eventReminder);
  registerHandler("event.update", eventUpdate);
  registerHandler("discovery.daily", discoveryDaily);
  registerHandler("discovery.weekly", discoveryWeekly);
}
