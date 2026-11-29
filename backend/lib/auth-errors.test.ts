import { describe, expect, it } from "vitest";
import { GOOGLE_OTHER_ACCOUNT, authErrorMessage, knownAuthErrorCode } from "./auth-errors";

describe("authErrorMessage", () => {
  it("is nothing when there's no error", () => {
    expect(authErrorMessage(null)).toBeNull();
    expect(authErrorMessage("")).toBeNull();
  });

  it("explains a cancelled Google sign-in", () => {
    expect(authErrorMessage("OAuthCallbackError")?.message).toMatch(/cancelled/);
  });

  it("never says 'server error' or 'configuration' to the user", () => {
    for (const code of ["Configuration", "CallbackRouteError", "InvalidCheck", "SomethingNew"]) {
      const m = authErrorMessage(code)!;
      expect(`${m.title} ${m.message}`).not.toMatch(/server|configuration|logs/i);
    }
  });

  it("tells a signed-in person to sign out first for a different Google account", () => {
    expect(authErrorMessage(GOOGLE_OTHER_ACCOUNT)?.signOutFirst).toBe(true);
    expect(authErrorMessage("OAuthAccountNotLinked")?.signOutFirst).toBe(true);
  });

  it("never echoes text from the address", () => {
    const evil = "<script>alert(1)</script>";
    const m = authErrorMessage(evil)!;
    expect(m.title + m.message).not.toContain("<script>");
  });

  it("doesn't treat object built-ins as codes", () => {
    expect(authErrorMessage("constructor")?.title).toBe(authErrorMessage("Configuration")?.title);
    expect(knownAuthErrorCode("__proto__")).toBe("Configuration");
  });
});

describe("knownAuthErrorCode", () => {
  it("passes known codes and replaces anything else", () => {
    expect(knownAuthErrorCode("AccessDenied")).toBe("AccessDenied");
    expect(knownAuthErrorCode("weird")).toBe("Configuration");
    expect(knownAuthErrorCode(null)).toBeNull();
  });
});
