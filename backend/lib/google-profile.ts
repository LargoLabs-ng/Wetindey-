import { sql } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";

/**
 * First and last name from a Google sign-in.
 *
 * Google sign-ups skip our sign-up form, so they arrived with no first or
 * last name — Profile showed two empty boxes and anything addressed to them
 * by first name fell back to their email. Google sends them: given_name and
 * family_name, plus a combined `name` that we split if those are missing.
 */
export function namesFromGoogle(profile: unknown): { firstName: string; lastName: string } | null {
  const p = (profile ?? {}) as Record<string, unknown>;
  const clean = (v: unknown) =>
    typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 100) : "";

  let firstName = clean(p.given_name);
  let lastName = clean(p.family_name);

  if (!firstName && !lastName) {
    const full = clean(p.name);
    if (!full) return null;
    const space = full.indexOf(" ");
    firstName = space === -1 ? full : full.slice(0, space);
    lastName = space === -1 ? "" : full.slice(space + 1);
  }
  if (!firstName && !lastName) return null;
  return { firstName, lastName };
}

/**
 * Fill in names that are EMPTY. Anything the person already typed — at
 * sign-up or on Profile — is left exactly as it is.
 */
export async function fillEmptyNames(
  userId: string,
  names: { firstName: string; lastName: string }
): Promise<void> {
  await db
    .update(users)
    .set({
      firstName: sql`coalesce(nullif(trim(${users.firstName}), ''), ${names.firstName || null})`,
      lastName: sql`coalesce(nullif(trim(${users.lastName}), ''), ${names.lastName || null})`,
    })
    .where(
      sql`${users.id} = ${userId} and (coalesce(trim(${users.firstName}), '') = '' or coalesce(trim(${users.lastName}), '') = '')`
    );
}
