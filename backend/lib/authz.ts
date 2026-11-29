import { and, asc, eq, inArray } from "drizzle-orm";
import { auth } from "@/auth";
import { can, type Capability } from "@/lib/permissions";
import { db } from "@/db";
import {
  eventStaff,
  events,
  organizationMembers,
  platformAdminAssignments,
  platformAdminPermissions,
  platformAdminRolePermissions,
} from "@/db/schema";
import type { AdminPermission } from "@/lib/admin-rbac";
import { getOwnedOrganizations, isHostingOrganization } from "@/lib/organiser-setup";

export type OrgRole =
  | "owner"
  | "event_manager"
  | "gate_staff"
  | "finance"
  | "viewer"
  | "promoter";

export async function getSessionUserId(): Promise<string | null> {
  const session = await auth();
  return session?.user?.id ?? null;
}

export async function getMembership(userId: string, organizationId: string) {
  const [membership] = await db
    .select()
    .from(organizationMembers)
    .where(
      and(
        eq(organizationMembers.userId, userId),
        eq(organizationMembers.organizationId, organizationId)
      )
    )
    .limit(1);
  return membership ?? null;
}

/**
 * The organisation this person runs.
 *
 * V1 simplification: an organiser owns one organisation. Someone who owns
 * more than one gets the oldest, consistently — the order used to be
 * whatever Postgres felt like returning.
 *
 * OWNER memberships only. An organisation-level membership in any other
 * role (the old team-invite route could create those) never let anyone
 * open that organisation's events — requireEventAccess ignores it — so it
 * must not make this return somebody else's organisation either. Before
 * this, it could: the Finance page would then answer "only the owner can
 * manage payouts" to a person who owns an organisation of their own.
 */
export async function getPrimaryOrganizationId(
  userId: string
): Promise<string | null> {
  const [membership] = await db
    .select({ organizationId: organizationMembers.organizationId })
    .from(organizationMembers)
    .where(
      and(
        eq(organizationMembers.userId, userId),
        eq(organizationMembers.role, "owner")
      )
    )
    .orderBy(asc(organizationMembers.createdAt))
    .limit(1);
  return membership?.organizationId ?? null;
}

// Per blueprint Section 20 — Event Manager can manage event details,
// tickets, attendees, and check-in, but not company-level settings.
// Gate Staff can only scan/search/check-in. Finance sees money, not
// operations. None of that is enforced by this function alone; each
// route composes these primitives for its specific action.
export function canManageEvents(role: OrgRole): boolean {
  return role === "owner" || role === "event_manager";
}

// Deleting an event is irreversible and destroys attendee/order history —
// restricted to Owner only, stricter than the general "manage" permission.
export function canDeleteEvent(role: OrgRole): boolean {
  return role === "owner";
}

/**
 * Every organization the user OWNS. Dashboard queries scope to this list so
 * one organizer can never read another organizer's data.
 *
 * Owner only, for the same reason as getPrimaryOrganizationId: callers
 * treat every organisation in this list as the user's own and label its
 * events "owner". A non-owner organisation membership must not turn into
 * a view of that organisation's whole event list.
 */
export async function getOrganizationIdsForUser(
  userId: string
): Promise<string[]> {
  const rows = await db
    .select({ organizationId: organizationMembers.organizationId })
    .from(organizationMembers)
    .where(
      and(
        eq(organizationMembers.userId, userId),
        eq(organizationMembers.role, "owner")
      )
    );
  return rows.map((r) => r.organizationId);
}

/**
 * Postgres throws on a malformed uuid rather than returning no rows, so a
 * hand-typed URL like /dashboard/events/abc/attendees produced a 500.
 * Screen the shape first and treat anything else as "not found".
 */
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-9a-f][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string | null | undefined): boolean {
  return !!value && UUID_RE.test(value);
}

/**
 * What somebody holds on an event: the role, plus the switches that sit
 * beside it. Passed around as one thing so a caller cannot check the role
 * and forget the flag — which would silently deny the money page to a
 * person the organiser had explicitly granted it to.
 */
export type Grant = { role: OrgRole; canSeeFinances: boolean };

export type EventAccess =
  | {
      ok: true;
      userId: string;
      role: OrgRole;
      canSeeFinances: boolean;
      event: typeof events.$inferSelect;
    }
  | { ok: false; status: 400 | 401 | 403 | 404; error: string };

/**
 * Single gate for every /api/dashboard/* route that takes an eventId:
 * the caller must be signed in AND be a member of the organization that
 * owns the event. Returns the event so callers don't refetch it.
 */
export async function requireEventAccess(
  eventId: string | null
): Promise<EventAccess> {
  if (!eventId) {
    return { ok: false, status: 400, error: "Missing eventId" };
  }
  if (!isUuid(eventId)) {
    return { ok: false, status: 404, error: "Event not found" };
  }

  const userId = await getSessionUserId();
  if (!userId) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  const event = await db.query.events.findFirst({
    where: eq(events.id, eventId),
  });
  if (!event) {
    return { ok: false, status: 404, error: "Event not found" };
  }

  // Ownership is a company-level fact: the org owner runs every event the
  // org runs, without needing to be staffed onto each one.
  const membership = await getMembership(userId, event.organizationId);
  if (membership && membership.role === "owner") {
    // The owner sees everything by definition; the switch is meaningless.
    return { ok: true, userId, role: "owner", canSeeFinances: true, event };
  }

  // Everyone else has to be staffed onto this specific event.
  const [assignment] = await db
    .select()
    .from(eventStaff)
    .where(
      and(
        eq(eventStaff.eventId, event.id),
        eq(eventStaff.userId, userId),
        eq(eventStaff.status, "active")
      )
    )
    .limit(1);

  if (!assignment) {
    // Deliberately 404, not 403: don't confirm the event exists to
    // someone who has no business knowing about it.
    return { ok: false, status: 404, error: "Event not found" };
  }

  return {
    ok: true,
    userId,
    role: assignment.role as OrgRole,
    canSeeFinances: assignment.canSeeFinances,
    event,
  };
}

export type CapabilityCheck =
  | {
      ok: true;
      userId: string;
      role: OrgRole;
      canSeeFinances: boolean;
      event: typeof events.$inferSelect;
    }
  | { ok: false; status: 400 | 401 | 403 | 404; error: string };

/**
 * Access + capability in one call, so a route can't accidentally check that
 * someone belongs to an event while forgetting to check what they may do.
 */
export async function requireEventCapability(
  eventId: string | null,
  capability: Capability
): Promise<CapabilityCheck> {
  const access = await requireEventAccess(eventId);
  if (!access.ok) return access;

  if (!can(access.role, capability, { canSeeFinances: access.canSeeFinances })) {
    return {
      ok: false,
      status: 403,
      error: "You do not have permission to do that on this event.",
    };
  }

  return access;
}

/** Events belonging to any organization the user is a member of. */
export async function getEventsForUser(userId: string) {
  const orgIds = await getOrganizationIdsForUser(userId);
  if (orgIds.length === 0) return [];
  return db
    .select()
    .from(events)
    .where(inArray(events.organizationId, orgIds));
}

export type OrgAccess =
  | { ok: true; userId: string; role: OrgRole; organizationId: string }
  | { ok: false; status: 400 | 401 | 403 | 404; error: string };

/**
 * Gate for organization-scoped routes. Accepts either an organizationId or
 * an eventId (the dashboard's team screens are event-scoped, so they send
 * the event) and confirms the caller is actually a member.
 */
export async function requireOrgAccess(input: {
  organizationId?: string | null;
  eventId?: string | null;
}): Promise<OrgAccess> {
  if (input.eventId) {
    const access = await requireEventAccess(input.eventId);
    if (!access.ok) return access;
    return {
      ok: true,
      userId: access.userId,
      role: access.role,
      organizationId: access.event.organizationId,
    };
  }

  if (!input.organizationId) {
    return { ok: false, status: 400, error: "Missing organizationId or eventId" };
  }
  if (!isUuid(input.organizationId)) {
    return { ok: false, status: 404, error: "Organization not found" };
  }

  const userId = await getSessionUserId();
  if (!userId) return { ok: false, status: 401, error: "Unauthorized" };

  const membership = await getMembership(userId, input.organizationId);
  if (!membership) {
    return { ok: false, status: 404, error: "Organization not found" };
  }

  return {
    ok: true,
    userId,
    role: membership.role as OrgRole,
    organizationId: input.organizationId,
  };
}

/**
 * Platform admin check.
 *
 * The environment allowlist remains the trusted bootstrap path. Additional
 * Super Admin access is backed by an explicit, active database assignment.
 */
export async function isPlatformAdmin(): Promise<boolean> {
  const session = await auth();
  const email = session?.user?.email?.toLowerCase();
  if (email && isTrustedPlatformAdmin(email)) return true;
  const userId = session?.user?.id;
  if (!userId || !isUuid(userId)) return false;

  try {
    const [assignment] = await db
      .select({ roleId: platformAdminAssignments.roleId })
      .from(platformAdminAssignments)
      .where(
        and(
          eq(platformAdminAssignments.userId, userId),
          eq(platformAdminAssignments.status, "active"),
          eq(platformAdminAssignments.roleId, "super_admin")
        )
      )
      .limit(1);
    return Boolean(assignment);
  } catch (error) {
    if (isMissingAdminRbacSchema(error)) return false;
    throw error;
  }
}

function isTrustedPlatformAdmin(email: string): boolean {
  const allowed = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  return allowed.includes(email);
}

function isMissingAdminRbacSchema(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "42P01"
  );
}

export async function hasAdminPermission(
  permission: AdminPermission
): Promise<boolean> {
  const session = await auth();
  const email = session?.user?.email?.toLowerCase();
  if (email && isTrustedPlatformAdmin(email)) return true;
  const userId = session?.user?.id;
  if (!userId || !isUuid(userId)) return false;

  try {
    const [row] = await db
      .select({ assignmentId: platformAdminAssignments.id })
      .from(platformAdminAssignments)
      .innerJoin(
        platformAdminRolePermissions,
        eq(
          platformAdminRolePermissions.roleId,
          platformAdminAssignments.roleId
        )
      )
      .innerJoin(
        platformAdminPermissions,
        eq(
          platformAdminPermissions.id,
          platformAdminRolePermissions.permissionId
        )
      )
      .where(
        and(
          eq(platformAdminAssignments.userId, userId),
          eq(platformAdminAssignments.status, "active"),
          eq(platformAdminPermissions.id, permission)
        )
      )
      .limit(1);
    return Boolean(row);
  } catch (error) {
    if (isMissingAdminRbacSchema(error)) return false;
    throw error;
  }
}

/**
 * The role a user actually holds *on a given event*.
 *
 * Organization owners are owners everywhere in their org; everyone else is
 * only whatever the event staffing table says they are, and null if they
 * were never staffed onto it.
 */
export async function getEventRole(
  userId: string,
  event: { id: string; organizationId: string }
): Promise<OrgRole | null> {
  const membership = await getMembership(userId, event.organizationId);
  if (membership && membership.role === "owner") return "owner";

  const [assignment] = await db
    .select({ role: eventStaff.role })
    .from(eventStaff)
    .where(
      and(
        eq(eventStaff.eventId, event.id),
        eq(eventStaff.userId, userId),
        eq(eventStaff.status, "active")
      )
    )
    .limit(1);

  return (assignment?.role as OrgRole) ?? null;
}

export type StaffedEvent = {
  id: string;
  title: string;
  slug: string;
  startDatetime: Date;
  /**
   * The date is provisional and hidden from buyers. Carried here so an
   * organiser's own surfaces can mark it — the flag hides the date from the
   * public, not from the person who set it.
   */
  dateTbd: boolean;
  /** For showing the date on the event's own clock (lib/event-time.ts). */
  timeZone: string;
  status: string;
  role: OrgRole;
};

/**
 * Every event this user can act on, with the role they hold on each.
 * Owned-org events come first as "owner"; staffed events follow.
 */
export async function getStaffedEvents(
  userId: string
): Promise<StaffedEvent[]> {
  const orgIds = await getOrganizationIdsForUser(userId);

  const owned = orgIds.length
    ? await db
        .select()
        .from(events)
        .where(inArray(events.organizationId, orgIds))
    : [];

  const ownedIds = new Set(owned.map((e) => e.id));

  const staffedRows = await db
    .select({ event: events, role: eventStaff.role })
    .from(eventStaff)
    .innerJoin(events, eq(eventStaff.eventId, events.id))
    .where(
      and(eq(eventStaff.userId, userId), eq(eventStaff.status, "active"))
    );

  const result: StaffedEvent[] = owned.map((e) => ({
    id: e.id,
    title: e.title,
    slug: e.slug,
    startDatetime: e.startDatetime,
    dateTbd: e.dateTbd,
    timeZone: e.timeZone,
    status: e.status,
    role: "owner" as OrgRole,
  }));

  for (const row of staffedRows) {
    if (ownedIds.has(row.event.id)) continue;
    result.push({
      id: row.event.id,
      title: row.event.title,
      slug: row.event.slug,
      startDatetime: row.event.startDatetime,
      dateTbd: row.event.dateTbd,
      timeZone: row.event.timeZone,
      status: row.event.status,
      role: row.role as OrgRole,
    });
  }

  return result;
}

/**
 * Should this user see the organizer dashboard at all?
 *
 * Org owners always do, even before they've created an event. Everyone else
 * needs at least one event they can view — which excludes gate staff, whose
 * whole remit is the scanner.
 */
export async function hasDashboardAccess(userId: string): Promise<boolean> {
  const staffed = await getStaffedEvents(userId);

  // Anything they can actually look at earns them the dashboard.
  if (staffed.some((e) => can(e.role, "event:view"))) return true;

  // Door crew who have since set up to host their own events. "Owns an
  // organisation" alone is not the test — early sign-ups handed every
  // account an empty one, volunteers included — but an organisation they
  // confirmed on the setup screen is a deliberate choice to host. What they
  // see in here is still only their own organisation's events.
  if (staffed.length > 0) {
    const owned = await getOwnedOrganizations(userId);
    if (owned.some(isHostingOrganization)) return true;
  }

  // Nothing viewable. If they are staffed on something regardless, they are
  // gate crew and belong at the scanner.
  if (staffed.length > 0) return false;

  // Staffed nowhere at all: a new organizer who still has to create their
  // first event.
  return true;
}
