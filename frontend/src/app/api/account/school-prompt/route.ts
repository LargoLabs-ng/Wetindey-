import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { accounts, users } from "@/db/schema";
import { getSessionUserId } from "@/lib/authz";

/**
 * GET /api/account/school-prompt → { show }
 *
 * Whether the home page should offer "Pick your school". Only for people
 * who sign in with Google (a Google login and no password) and have no
 * university yet: they skipped the sign-up form that asks. Someone who
 * signed up by email and later connected Google already saw that form, so
 * isn't asked again here. Signed out → { show: false }, so the page can
 * always call it.
 */
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ show: false });

  const [row] = await db
    .select({
      universityId: users.universityId,
      passwordHash: users.passwordHash,
      google: accounts.providerAccountId,
    })
    .from(users)
    .leftJoin(accounts, and(eq(accounts.userId, users.id), eq(accounts.provider, "google")))
    .where(eq(users.id, userId))
    .limit(1);

  return NextResponse.json({
    show: Boolean(row && row.google && !row.passwordHash && !row.universityId),
  });
}
