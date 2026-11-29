import { describe, expect, it } from "vitest";
import { createVerificationToken } from "./email-verification";
import {
  RESET_TTL_MS,
  checkNewPassword,
  claimMatchesAccount,
  createResetToken,
  readResetToken,
} from "./password-reset";

const S = { secret: "test-secret" };
const NOW = 1_800_000_000_000;
const account = { userId: "u1", email: "Ada@Example.com", passwordHash: "$2a$12$old" };

describe("reset tokens", () => {
  it("round-trips for an hour, then expires", () => {
    const token = createResetToken(account, { ...S, now: NOW });
    expect(readResetToken(token, { ...S, now: NOW + RESET_TTL_MS - 1 })?.userId).toBe("u1");
    expect(readResetToken(token, { ...S, now: NOW + RESET_TTL_MS + 1 })).toBeNull();
  });

  it("stores the address lower-cased", () => {
    const token = createResetToken(account, { ...S, now: NOW });
    expect(readResetToken(token, { ...S, now: NOW })?.email).toBe("ada@example.com");
  });

  it("refuses a tampered token or the wrong secret", () => {
    const token = createResetToken(account, { ...S, now: NOW });
    const [body, sig] = token.split(".");
    const forged = Buffer.from(
      JSON.stringify({ ...JSON.parse(Buffer.from(body, "base64url").toString()), u: "u2" })
    ).toString("base64url");
    expect(readResetToken(`${forged}.${sig}`, { ...S, now: NOW })).toBeNull();
    expect(readResetToken(token, { secret: "other", now: NOW })).toBeNull();
    expect(readResetToken("junk", { ...S, now: NOW })).toBeNull();
    expect(readResetToken(null, { ...S, now: NOW })).toBeNull();
  });

  it("never accepts an email-verification token as a reset token", () => {
    const verify = createVerificationToken({ userId: "u1", email: "ada@example.com" }, { ...S, now: NOW });
    expect(readResetToken(verify, { ...S, now: NOW })).toBeNull();
  });
});

describe("single use", () => {
  it("matches the account while the password is unchanged", () => {
    const claim = readResetToken(createResetToken(account, { ...S, now: NOW }), { ...S, now: NOW })!;
    expect(claimMatchesAccount(claim, { email: "ada@example.com", passwordHash: "$2a$12$old" }, S)).toBe(true);
  });

  it("dies as soon as the password changes", () => {
    const claim = readResetToken(createResetToken(account, { ...S, now: NOW }), { ...S, now: NOW })!;
    expect(claimMatchesAccount(claim, { email: "ada@example.com", passwordHash: "$2a$12$new" }, S)).toBe(false);
  });

  it("lets an account with no password set one, once", () => {
    const noPassword = { ...account, passwordHash: null };
    const claim = readResetToken(createResetToken(noPassword, { ...S, now: NOW }), { ...S, now: NOW })!;
    expect(claimMatchesAccount(claim, { email: "ada@example.com", passwordHash: null }, S)).toBe(true);
    expect(claimMatchesAccount(claim, { email: "ada@example.com", passwordHash: "$2a$12$set" }, S)).toBe(false);
  });

  it("refuses if the account's address is no longer the one it was sent to", () => {
    const claim = readResetToken(createResetToken(account, { ...S, now: NOW }), { ...S, now: NOW })!;
    expect(claimMatchesAccount(claim, { email: "new@example.com", passwordHash: "$2a$12$old" }, S)).toBe(false);
  });
});

describe("checkNewPassword", () => {
  it("needs 8 characters", () => {
    expect(checkNewPassword("short").ok).toBe(false);
    expect(checkNewPassword("long enough").ok).toBe(true);
    expect(checkNewPassword(undefined).ok).toBe(false);
  });
  it("refuses more than bcrypt reads (72 bytes)", () => {
    expect(checkNewPassword("a".repeat(72)).ok).toBe(true);
    expect(checkNewPassword("a".repeat(73)).ok).toBe(false);
  });
});
