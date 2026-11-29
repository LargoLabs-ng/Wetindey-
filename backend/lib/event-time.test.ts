import { describe, expect, it } from "vitest";
import { DEFAULT_EVENT_TIME_ZONE, eventTimeZone, formatEventTime } from "./event-time";

// 17:00 UTC on Sunday 13 December 2026 is 18:00 in Lagos (UTC+1).
const SIX_PM_LAGOS = "2026-12-13T17:00:00.000Z";
const TIME = { hour: "2-digit", minute: "2-digit", hour12: false } as const;

describe("formatEventTime", () => {
  it("shows the time on the event's clock, not the server's", () => {
    expect(formatEventTime(SIX_PM_LAGOS, "Africa/Lagos", TIME)).toBe("18:00");
  });

  it("follows the event's own zone when it isn't Lagos", () => {
    expect(formatEventTime(SIX_PM_LAGOS, "Europe/London", TIME)).toBe("17:00");
  });

  it("gets the day right near midnight", () => {
    // 23:30 UTC on the 13th is 00:30 on the 14th in Lagos.
    const late = "2026-12-13T23:30:00.000Z";
    expect(formatEventTime(late, "Africa/Lagos", { day: "numeric" })).toBe("14");
  });

  it("falls back to Lagos for a missing or broken zone", () => {
    expect(formatEventTime(SIX_PM_LAGOS, null, TIME)).toBe("18:00");
    expect(formatEventTime(SIX_PM_LAGOS, "Not/AZone", TIME)).toBe("18:00");
  });
});

describe("eventTimeZone", () => {
  it("keeps a real zone and replaces a bad one", () => {
    expect(eventTimeZone("Africa/Accra")).toBe("Africa/Accra");
    expect(eventTimeZone("")).toBe(DEFAULT_EVENT_TIME_ZONE);
    expect(eventTimeZone("nonsense")).toBe(DEFAULT_EVENT_TIME_ZONE);
  });
});
