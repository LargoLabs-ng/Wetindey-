/**
 * Sign-in problems, in words a student would understand.
 *
 * Auth.js reports problems as a short code in the address — /login?error=…
 * or /auth-error?error=… Before this, the sign-in page ignored the code (a
 * cancelled Google sign-in just dropped people back with no word), and
 * anything else went to Auth.js's own page, which said "Server error: there
 * is a problem with the server configuration" for something as ordinary as
 * pressing Back mid-sign-in.
 *
 * Only codes listed here are ever shown, and only as these fixed sentences.
 * The code itself is never echoed onto the page, so a doctored link can't
 * put its own text there, and no internal detail reaches the screen.
 */

export type AuthErrorMessage = {
  title: string;
  message: string;
  /** Whether "sign out, then try again" is the way forward. */
  signOutFirst?: boolean;
};

/** Sent by our own sign-in check when a signed-in person presses Google with a different account. */
export const GOOGLE_OTHER_ACCOUNT = "GoogleOtherAccount";

const GENERIC: AuthErrorMessage = {
  title: "We couldn't sign you in",
  message:
    "Something interrupted the sign-in — it may have taken too long, the page may have been refreshed or opened in another browser, or the link was already used. Please try again.",
};

const MESSAGES: Record<string, AuthErrorMessage> = {
  // Cancelled on Google's screen, or Google sent back an error.
  OAuthCallbackError: {
    title: "Google sign-in didn't finish",
    message:
      "It looks like Google sign-in was cancelled. You can try again, or sign in with your email and password.",
  },
  // Our checks said no (e.g. Google hasn't confirmed the address).
  AccessDenied: {
    title: "We couldn't use that Google account",
    message:
      "Google hasn't confirmed the email address on that account, so we can't sign you in with it. Use a Google account with a confirmed email, or sign in with your email and password.",
  },
  [GOOGLE_OTHER_ACCOUNT]: {
    title: "You're signed in to a different account",
    message:
      "That Google account doesn't match the account you're signed in to, so we didn't connect them. To use that Google account, sign out first and then sign in with Google.",
    signOutFirst: true,
  },
  OAuthAccountNotLinked: {
    title: "That Google account belongs to another account",
    message:
      "That Google account is already connected to a different Wetin Dey account. Sign out first, then sign in with Google to open that account.",
    signOutFirst: true,
  },
  MissingCSRF: {
    title: "That page had expired",
    message: "The sign-in page was open for too long. Please try again.",
  },
  CredentialsSignin: {
    title: "Invalid email or password",
    message: "Check your email and password and try again.",
  },
  // Auth.js's catch-all: expired, reused or broken returns from Google, a
  // check that failed, or a real fault on our side. Never "server error".
  Configuration: GENERIC,
  CallbackRouteError: GENERIC,
  InvalidCheck: GENERIC,
  OAuthSignInError: {
    title: "We couldn't reach Google",
    message: "Google sign-in couldn't start just now. Please try again in a moment, or sign in with your email and password.",
  },
};

/**
 * The message for an error code from the address, or null when there is no
 * code. Unknown codes get the general message rather than nothing.
 */
export function authErrorMessage(code: string | null | undefined): AuthErrorMessage | null {
  if (!code) return null;
  return Object.prototype.hasOwnProperty.call(MESSAGES, code) ? MESSAGES[code] : GENERIC;
}

/** Only known codes are passed along between pages; anything else becomes "Configuration". */
export function knownAuthErrorCode(code: string | null | undefined): string | null {
  if (!code) return null;
  return Object.prototype.hasOwnProperty.call(MESSAGES, code) ? code : "Configuration";
}
