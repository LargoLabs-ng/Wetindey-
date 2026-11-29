import { describe, expect, it } from "vitest";
import { appBase } from "./app-url";

describe("appBase — where emailed links point", () => {
  const live = "https://wetindey.com.ng";

  it("production uses the configured address", () => {
    expect(appBase({ VERCEL_ENV: "production", NEXT_PUBLIC_APP_URL: live, VERCEL_BRANCH_URL: "x.vercel.app" })).toBe(live);
  });

  it("a Preview uses its own branch address, not the configured one", () => {
    expect(
      appBase({
        VERCEL_ENV: "preview",
        NEXT_PUBLIC_APP_URL: "https://wetindey-git-feature-notifications-phase-2-largolab-4410.vercel.app",
        VERCEL_BRANCH_URL: "wetindey-git-feature-google-polish-largolab-4410.vercel.app",
      })
    ).toBe("https://wetindey-git-feature-google-polish-largolab-4410.vercel.app");
  });

  it("a Preview without a branch address falls back to the configured one", () => {
    expect(appBase({ VERCEL_ENV: "preview", NEXT_PUBLIC_APP_URL: live + "/" })).toBe(live);
  });

  it("outside Vercel: configured address, else localhost; trailing slash removed", () => {
    expect(appBase({ NEXT_PUBLIC_APP_URL: " https://example.ng/ " })).toBe("https://example.ng");
    expect(appBase({})).toBe("http://localhost:3000");
  });
});
