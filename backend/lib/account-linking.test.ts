import { describe, expect, it } from "vitest";
import { decideGoogleLink, decideSignedInGoogle, emailsMatch } from "./account-linking";

describe("decideGoogleLink", () => {
  it("refuses a Google sign-in whose email Google hasn't confirmed", () => {
    expect(decideGoogleLink({ googleEmailVerified: false, existing: null })).toBe("deny");
    expect(
      decideGoogleLink({
        googleEmailVerified: false,
        existing: { hasPassword: true, emailVerified: true },
      })
    ).toBe("deny");
  });

  it("allows a brand-new account", () => {
    expect(decideGoogleLink({ googleEmailVerified: true, existing: null })).toBe("allow");
  });

  it("drops a password nobody ever confirmed (the takeover case)", () => {
    expect(
      decideGoogleLink({
        googleEmailVerified: true,
        existing: { hasPassword: true, emailVerified: false },
      })
    ).toBe("allow-drop-password");
  });

  it("keeps a password whose owner confirmed the email", () => {
    expect(
      decideGoogleLink({
        googleEmailVerified: true,
        existing: { hasPassword: true, emailVerified: true },
      })
    ).toBe("allow");
  });

  it("allows an existing Google-only account", () => {
    expect(
      decideGoogleLink({
        googleEmailVerified: true,
        existing: { hasPassword: false, emailVerified: true },
      })
    ).toBe("allow");
  });
});

describe("emailsMatch", () => {
  it("ignores capitals and spaces, never matches empty", () => {
    expect(emailsMatch("Ada@Gmail.com ", "ada@gmail.com")).toBe(true);
    expect(emailsMatch("ada@gmail.com", "ada2@gmail.com")).toBe(false);
    expect(emailsMatch("", "")).toBe(false);
    expect(emailsMatch(null, undefined)).toBe(false);
  });
});

describe("decideSignedInGoogle — pressing Google while already signed in", () => {
  const base = {
    signedInUserId: "u-ada",
    signedInEmail: "ada@gmail.com",
    googleEmail: "ada@gmail.com",
    googleEmailVerified: true,
    googleLinkedToUserId: null as string | null,
  };

  it("allows Google with the same confirmed address", () => {
    expect(decideSignedInGoogle(base)).toBe("continue");
  });

  it("refuses a Google account with a different address (the pre-takeover attack)", () => {
    expect(decideSignedInGoogle({ ...base, googleEmail: "impostor@gmail.com" })).toBe("refuse");
  });

  it("refuses the same address if Google hasn't confirmed it", () => {
    expect(decideSignedInGoogle({ ...base, googleEmailVerified: false })).toBe("refuse");
  });

  it("allows this account's own, already-attached Google login", () => {
    expect(
      decideSignedInGoogle({ ...base, googleEmail: "renamed@gmail.com", googleLinkedToUserId: "u-ada" })
    ).toBe("continue");
  });

  it("refuses a Google login already attached to another account", () => {
    expect(decideSignedInGoogle({ ...base, googleLinkedToUserId: "u-someone-else" })).toBe("refuse");
  });
});
