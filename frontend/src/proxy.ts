import { NextResponse } from "next/server";
import { auth } from "@/auth";

// Sends signed-out visitors to sign in before /dashboard (organisers and
// their team) and /checkin (the door scanner). Being signed in is not enough
// on its own: each page then checks what this person may do there.
//
// Buying a ticket also needs an account (since November 2026), but that is
// enforced by the event page and the orders API, not here — event pages
// themselves stay public.
export default auth((req) => {
  const isLoggedIn = !!req.auth;
  const path = req.nextUrl.pathname;
  // /checkin is the gate console — same rule, and its own layout double-checks.
  const isProtected =
    path.startsWith("/dashboard") || path.startsWith("/checkin");

  if (isProtected && !isLoggedIn) {
    const loginUrl = new URL("/login", req.nextUrl.origin);
    loginUrl.searchParams.set("callbackUrl", req.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }
});

export const config = {
  matcher: ["/dashboard/:path*", "/checkin/:path*"],
};
