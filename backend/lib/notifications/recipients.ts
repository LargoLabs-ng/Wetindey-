/**
 * Shared recipient lookups, using the existing permission rules.
 *
 * Checked when the notification is built, not when the event happened, so
 * someone removed from a role stops receiving its notifications straight
 * away.
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  eventStaff,
  events,
  organizationMembers,
  organizations,
  platformAdminAssignments,
  platformAdminRolePermissions,
  users,
} from "@/db/schema";
import type { AdminPermission } from "@/lib/admin-rbac";
import type { OrgRole } from "@/lib/authz";
import { can, type Capability } from "@/lib/permissions";

export type Person = { userId: string; email: string; firstName: string | null };

/**
 * Admins who hold `permission`: anyone with an active admin role that grants
 * it, plus the ADMIN_EMAILS addresses (who count as Super Admin everywhere,
 * as in authz.ts). Only people with an account can be notified in-app.
 */
export async function adminsWithPermission(permission: AdminPermission): Promise<Person[]> {
  const people = new Map<string, Person>();

  try {
    const assigned = await db
      .select({ userId: users.id, email: users.email, firstName: users.firstName })
      .from(platformAdminAssignments)
      .innerJoin(
        platformAdminRolePermissions,
        eq(platformAdminRolePermissions.roleId, platformAdminAssignments.roleId)
      )
      .innerJoin(users, eq(users.id, platformAdminAssignments.userId))
      .where(
        and(
          eq(platformAdminAssignments.status, "active"),
          eq(platformAdminRolePermissions.permissionId, permission)
        )
      );
    for (const p of assigned) people.set(p.userId, p);
  } catch (error) {
    // Databases without the admin-roles tables (0018) still have ADMIN_EMAILS.
    if ((error as { code?: string })?.code !== "42P01") throw error;
  }

  const allowlist = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (allowlist.length > 0) {
    const listed = await db
      .select({ userId: users.id, email: users.email, firstName: users.firstName })
      .from(users)
      .where(inArray(sql`lower(${users.email})`, allowlist));
    for (const p of listed) people.set(p.userId, p);
  }

  return [...people.values()];
}

/**
 * Super admins: active `super_admin` assignments plus ADMIN_EMAILS. Most admin
 * pages today (payment reviews, departments) are Super Admin only, so their
 * alerts go to the same people.
 */
export async function superAdmins(): Promise<Person[]> {
  const people = new Map<string, Person>();
  try {
    const assigned = await db
      .select({ userId: users.id, email: users.email, firstName: users.firstName })
      .from(platformAdminAssignments)
      .innerJoin(users, eq(users.id, platformAdminAssignments.userId))
      .where(
        and(
          eq(platformAdminAssignments.status, "active"),
          eq(platformAdminAssignments.roleId, "super_admin")
        )
      );
    for (const p of assigned) people.set(p.userId, p);
  } catch (error) {
    if ((error as { code?: string })?.code !== "42P01") throw error;
  }
  const allowlist = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (allowlist.length > 0) {
    const listed = await db
      .select({ userId: users.id, email: users.email, firstName: users.firstName })
      .from(users)
      .where(inArray(sql`lower(${users.email})`, allowlist));
    for (const p of listed) people.set(p.userId, p);
  }
  return [...people.values()];
}

/**
 * An organization's owners: the owner on the organization row, plus any
 * active member with the owner role. Payouts and bank alerts go only here.
 */
export async function organizationOwners(organizationId: string): Promise<Person[]> {
  const people = new Map<string, Person>();
  const [org] = await db
    .select({ userId: users.id, email: users.email, firstName: users.firstName })
    .from(organizations)
    .innerJoin(users, eq(users.id, organizations.ownerId))
    .where(eq(organizations.id, organizationId))
    .limit(1);
  if (org) people.set(org.userId, org);
  const members = await db
    .select({ userId: users.id, email: users.email, firstName: users.firstName })
    .from(organizationMembers)
    .innerJoin(users, eq(users.id, organizationMembers.userId))
    .where(
      and(
        eq(organizationMembers.organizationId, organizationId),
        eq(organizationMembers.role, "owner"),
        eq(organizationMembers.status, "active")
      )
    );
  for (const m of members) people.set(m.userId, m);
  return [...people.values()];
}

/**
 * Everyone on an event's team who holds `capability`, using the same rules
 * as the dashboard (lib/permissions.ts): the organization's owners always;
 * staff only while their event_staff row is active, by role and by the
 * "can see finances" switch. So "finance:view" means the owner plus
 * finance-authorized staff, and "event:edit" means the owner plus editors.
 */
export async function eventTeam(eventId: string, capability: Capability): Promise<Person[]> {
  const [event] = await db
    .select({ organizationId: events.organizationId })
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);
  if (!event) return [];

  const people = new Map<string, Person>();
  for (const owner of await organizationOwners(event.organizationId)) {
    people.set(owner.userId, owner);
  }

  const staff = await db
    .select({
      userId: users.id,
      email: users.email,
      firstName: users.firstName,
      role: eventStaff.role,
      canSeeFinances: eventStaff.canSeeFinances,
    })
    .from(eventStaff)
    .innerJoin(users, eq(users.id, eventStaff.userId))
    .where(and(eq(eventStaff.eventId, eventId), eq(eventStaff.status, "active")));
  for (const s of staff) {
    if (can(s.role as OrgRole, capability, { canSeeFinances: s.canSeeFinances })) {
      people.set(s.userId, { userId: s.userId, email: s.email, firstName: s.firstName });
    }
  }
  return [...people.values()];
}

/** Someone holding tickets: an account, or (for an old guest order) just an email. */
export type Holder = { userId: string | null; email: string; firstName: string | null };

export const LIVE_TICKETS = ["valid", "checked_in"] as const;

/**
 * Everyone holding tickets for an event, one row per person, a page at a time.
 *
 * "Holding" means the BUYER of a paid order (free RSVPs are paid orders at
 * ₦0) that still has at least one ticket in `ticketStatuses`. Never a friend
 * named as an attendee on someone else's order: their ticket reaches them
 * through the buyer, as with tickets today.
 *
 * Whose account an order belongs to follows the rule on My events
 * (api/tickets/mine): the order's buyer account; or, for an older guest
 * order with no buyer, the account with that email — but only once the
 * account has confirmed the address. A guest buyer with no such account is
 * still returned, with an email and no account, so emails can reach them.
 *
 * Paged by a stable key (the account id, or "guest:<email>"), so a big
 * audience is handled a page per run and a re-run skips nobody.
 */
export async function ticketHolders(
  eventId: string,
  ticketStatuses: readonly string[],
  cursor: string | null,
  pageSize: number
): Promise<{ holders: Holder[]; nextCursor: string | null }> {
  const statuses = sql.join(
    ticketStatuses.map((s) => sql`${s}`),
    sql`, `
  );
  const rows = (await db.execute(sql`
    WITH owners AS (
      SELECT
        coalesce(o.buyer_id, va.id) AS user_id,
        coalesce(bu.email, va.email, o.email) AS email,
        coalesce(bu.first_name, va.first_name) AS first_name
      FROM orders o
      LEFT JOIN users bu ON bu.id = o.buyer_id
      LEFT JOIN users va
        ON o.buyer_id IS NULL
       AND va.email_verified IS NOT NULL
       AND lower(trim(va.email)) = lower(trim(o.email))
      WHERE o.event_id = ${eventId}
        AND o.status = 'paid'
        AND EXISTS (
          SELECT 1 FROM tickets t WHERE t.order_id = o.id AND t.status IN (${statuses})
        )
    ),
    people AS (
      SELECT DISTINCT ON (k)
        coalesce(user_id::text, 'guest:' || lower(trim(email))) AS k,
        user_id, trim(email) AS email, first_name
      FROM owners
      WHERE user_id IS NOT NULL OR coalesce(trim(email), '') <> ''
      ORDER BY k, user_id NULLS LAST
    )
    SELECT k, user_id, email, first_name FROM people
    WHERE ${cursor}::text IS NULL OR k > ${cursor}::text
    ORDER BY k
    LIMIT ${pageSize + 1}`)) as unknown as Array<{
    k: string;
    user_id: string | null;
    email: string;
    first_name: string | null;
  }>;

  const page = rows.slice(0, pageSize);
  return {
    holders: page.map((r) => ({ userId: r.user_id, email: r.email, firstName: r.first_name })),
    nextCursor: rows.length > pageSize ? page[page.length - 1].k : null,
  };
}

/** How many people hold tickets for an event (for the reminder email check). */
export async function countTicketHolders(eventId: string): Promise<number> {
  let total = 0;
  let cursor: string | null = null;
  // Counted with the same rule as the list, so the two can never disagree.
  do {
    const { holders, nextCursor } = await ticketHolders(eventId, LIVE_TICKETS, cursor, 2000);
    total += holders.length;
    cursor = nextCursor;
  } while (cursor);
  return total;
}

/**
 * The account an order belongs to, by the same rule as ticketHolders():
 * its buyer, or the confirmed account with that email for an old guest order.
 */
export async function orderOwner(orderId: string): Promise<Holder | null> {
  const [row] = (await db.execute(sql`
    SELECT coalesce(o.buyer_id, va.id) AS user_id,
           coalesce(bu.email, va.email, o.email) AS email,
           coalesce(bu.first_name, va.first_name) AS first_name
    FROM orders o
    LEFT JOIN users bu ON bu.id = o.buyer_id
    LEFT JOIN users va
      ON o.buyer_id IS NULL
     AND va.email_verified IS NOT NULL
     AND lower(trim(va.email)) = lower(trim(o.email))
    WHERE o.id = ${orderId}
    LIMIT 1`)) as unknown as Array<{ user_id: string | null; email: string; first_name: string | null }>;
  return row ? { userId: row.user_id, email: row.email, firstName: row.first_name } : null;
}
