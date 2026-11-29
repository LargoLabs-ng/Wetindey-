/**
 * One place that runs a notification task, shared by the schedule endpoint
 * (QStash / Vercel cron) and the admin "Process now" buttons.
 */
import { notificationsEnabled } from "./config";
import { checkNotificationHealth } from "./health";
import { cleanUpOldNotifications } from "./maintenance";
import { runReconciliationSweep } from "./sweep";
import { runWorker } from "./worker";
import { digestsEnabled, recordDailyDigests } from "./digests";
import { recordDiscovery, scheduleReminders } from "./attendee";

export const TASKS = ["worker", "daily", "discovery-daily", "discovery-weekly"] as const;
export type Task = (typeof TASKS)[number];

export type TaskResult =
  | { skipped: string }
  | {
      task: Task;
      sweep?: Awaited<ReturnType<typeof runReconciliationSweep>>;
      cleanup?: Awaited<ReturnType<typeof cleanUpOldNotifications>>;
      health?: Awaited<ReturnType<typeof checkNotificationHealth>>;
      digests?: Awaited<ReturnType<typeof recordDailyDigests>> | "off";
      reminders?: Awaited<ReturnType<typeof scheduleReminders>> | { error: string };
      discovery?: Awaited<ReturnType<typeof recordDiscovery>> | { error: string };
      worker: Awaited<ReturnType<typeof runWorker>>;
    };

/** Throws if the run genuinely couldn't happen (the caller turns that into an error status). */
export async function runNotificationTask(task: Task, source: string = task): Promise<TaskResult> {
  if (!notificationsEnabled()) {
    return { skipped: "Notifications are switched off (NOTIFICATIONS_ENABLED)." };
  }
  const sweep = task === "daily" ? await runReconciliationSweep() : undefined;
  const cleanup = task === "daily" ? await cleanUpOldNotifications() : undefined;
  const health = task === "daily" ? await checkNotificationHealth() : undefined;
  // Yesterday's summary emails, once per Lagos date (the backup run later in
  // the morning finds them already recorded). The worker below sends them.
  const digests = task === "daily" ? (digestsEnabled() ? await recordDailyDigests() : ("off" as const)) : undefined;
  // Reminders are checked on every run (every 2 minutes): an event 20 to 24
  // hours away gets its reminder recorded once. New-event bundles (and the
  // Monday email) once a day, on the morning run. Neither may stop the
  // worker below from sending what's already waiting.
  const reminders = await attempt(() => scheduleReminders());
  const discovery =
    task === "daily" || task === "discovery-daily" || task === "discovery-weekly"
      ? await attempt(() => recordDiscovery())
      : undefined;
  const worker = await runWorker({ source });
  const summary = { task, sweep, cleanup, health, digests, reminders, discovery, worker };
  console.log("Notification run:", JSON.stringify(summary));
  return summary;
}

async function attempt<T>(run: () => Promise<T>): Promise<T | { error: string }> {
  try {
    return await run();
  } catch (error) {
    console.error("Notification scheduling step failed:", error);
    return { error: error instanceof Error ? error.message : String(error) };
  }
}
