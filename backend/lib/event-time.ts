/**
 * Showing an event's date and time in the event's own time zone.
 *
 * Why this exists: the server runs on UTC. A date formatted on the server
 * without a time zone comes out in UTC, so a 6:00pm Lagos event printed as
 * "17:00" — on the organiser's dashboard, and in the ticket email. Pages
 * rendered in the buyer's browser got it right only because the browser
 * happened to be in Lagos too.
 *
 * Every event stores its zone (events.time_zone, "Africa/Lagos" by default).
 * Anything that prints an event's time on the server goes through here.
 */

export const DEFAULT_EVENT_TIME_ZONE = "Africa/Lagos";

/** The event's zone if it is a real one, otherwise Lagos. Never throws. */
export function eventTimeZone(timeZone: string | null | undefined): string {
  if (!timeZone) return DEFAULT_EVENT_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("en", { timeZone });
    return timeZone;
  } catch {
    return DEFAULT_EVENT_TIME_ZONE;
  }
}

/**
 * Format a moment as it reads on the clock where the event happens.
 * Same options as toLocaleString; the time zone is always filled in.
 */
export function formatEventTime(
  value: Date | string,
  timeZone: string | null | undefined,
  options: Intl.DateTimeFormatOptions
): string {
  return new Date(value).toLocaleString("en-NG", {
    ...options,
    timeZone: eventTimeZone(timeZone),
  });
}
