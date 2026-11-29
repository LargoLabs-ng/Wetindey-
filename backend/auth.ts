import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { users, accounts, organizations, organizationMembers } from "@/db/schema";
import { verifyPassword } from "@/lib/password";
import { markEmailVerified } from "@/lib/buyer-account";
import { decideGoogleLink, decideSignedInGoogle, emailsMatch } from "@/lib/account-linking";
import { GOOGLE_OTHER_ACCOUNT } from "@/lib/auth-errors";
import { generateUniqueSlug } from "@/lib/slug";
import { fillEmptyNames, namesFromGoogle } from "@/lib/google-profile";

const googleConfigured = Boolean(
  process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET
);

/**
 * Who is signed in on this request, if anyone, as stored in the database.
 * Used only by the Google sign-in check below. If the session can't be
 * read, Google sign-in is refused rather than allowed to attach itself to
 * an account nobody checked (fail closed).
 */
async function signedInAccount(): Promise<{ id: string; email: string } | null> {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  const [row] = await db
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);
  return row ?? null;
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  secret: process.env.AUTH_SECRET,
  adapter: DrizzleAdapter(db, { usersTable: users, accountsTable: accounts }),
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
    // Our own page for sign-in problems, instead of Auth.js's built-in one
    // ("Server error: there is a problem with the server configuration").
    error: "/auth-error",
  },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      authorize: async (credentials) => {
        const email = credentials?.email as string | undefined;
        const password = credentials?.password as string | undefined;

        if (!email || !password) return null;

        const [user] = await db
          .select()
          .from(users)
          .where(eq(users.email, email.toLowerCase()))
          .limit(1);

        if (!user || !user.passwordHash) return null;

        const valid = await verifyPassword(password, user.passwordHash);
        if (!valid) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name ?? `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim(),
        };
      },
    }),
    ...(googleConfigured
      ? [
          Google({
            // Joins a Google sign-in to an existing account with the same
            // email. Made safe by the signIn callback below, which removes
            // any password whose owner never confirmed the address
            // (see lib/account-linking.ts).
            allowDangerousEmailAccountLinking: true,
          }),
        ]
      : []),
  ],
  // No `createUser` event any more. It used to create an organization for
  // every new account, which made sense when every account was an organizer.
  // Students have accounts now, and an empty company attached to each one
  // breaks the routing that decides between the organizer dashboard and the
  // gate console. Organizations are created on demand instead — see
  // ensureOrganizationForUser in lib/organization.ts.
  events: {
    // Auth.js creates Google users with email_verified empty, even though
    // Google only signs someone in once it has confirmed the address.
    // Checkout requires a verified email, so record what Google told us.
    //
    // Only when Google confirmed THIS account's address. `user` is whichever
    // account the sign-in ended up in; if that's not the address Google
    // checked, Google has proved nothing about it. (Before this check, a
    // Google account attached to someone else's account marked that
    // account's email confirmed — see decideSignedInGoogle.)
    async signIn({ user, account, profile }) {
      if (
        account?.provider === "google" &&
        profile?.email_verified === true &&
        typeof user?.id === "string" &&
        emailsMatch(user.email, typeof profile.email === "string" ? profile.email : null)
      ) {
        await markEmailVerified(user.id);
        // Google sign-ups never see our sign-up form, so take their first
        // and last name from Google — only into boxes that are still empty.
        const names = namesFromGoogle(profile);
        if (names) await fillEmptyNames(user.id, names);
      }
    },
  },
  callbacks: {
    // Runs before Auth.js joins a Google sign-in to an existing account.
    async signIn({ account, profile }) {
      if (account?.provider !== "google") return true;

      const email = typeof profile?.email === "string" ? profile.email.trim().toLowerCase() : "";
      const googleEmailVerified = profile?.email_verified === true && email !== "";

      // Already signed in? Auth.js would attach this Google account to the
      // signed-in account whatever its email. Only allow it when it is that
      // account's own Google login, or Google confirmed the same address.
      const current = await signedInAccount();
      if (current) {
        const [linked] = await db
          .select({ userId: accounts.userId })
          .from(accounts)
          .where(
            and(
              eq(accounts.provider, "google"),
              eq(accounts.providerAccountId, account.providerAccountId)
            )
          )
          .limit(1);
        const decision = decideSignedInGoogle({
          signedInUserId: current.id,
          signedInEmail: current.email,
          googleEmail: email,
          googleEmailVerified,
          googleLinkedToUserId: linked?.userId ?? null,
        });
        if (decision === "refuse") {
          console.warn(
            `Google sign-in refused: account ${current.id} is signed in and the Google account doesn't match it`
          );
          // A path on this site: Auth.js redirects there instead of signing in.
          return `/auth-error?error=${GOOGLE_OTHER_ACCOUNT}`;
        }
      }

      const [existing] = email
        ? await db
            .select({
              id: users.id,
              passwordHash: users.passwordHash,
              emailVerified: users.emailVerified,
            })
            .from(users)
            .where(sql`lower(${users.email}) = ${email}`)
            .limit(1)
        : [];

      const decision = decideGoogleLink({
        googleEmailVerified,
        existing: existing
          ? {
              hasPassword: Boolean(existing.passwordHash),
              emailVerified: existing.emailVerified !== null,
            }
          : null,
      });

      if (decision === "deny") return false;

      if (decision === "allow-drop-password" && existing) {
        // Google has just proved this person owns the address; a password
        // that was never confirmed may belong to someone else. Remove it.
        // The events.signIn handler below then marks the email verified.
        await db
          .update(users)
          .set({ passwordHash: null, updatedAt: new Date() })
          .where(eq(users.id, existing.id));
        console.warn(
          `Google sign-in removed an unconfirmed password from account ${existing.id}`
        );
      }

      return true;
    },
    async jwt({ token, user }) {
      if (user) token.userId = user.id;
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.userId) {
        (session.user as { id?: string }).id = token.userId as string;
      }
      return session;
    },
  },
});
