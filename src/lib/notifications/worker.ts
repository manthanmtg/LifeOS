import "server-only";
import { runBackup } from "@/lib/backups/service";
import { getDb } from "@/lib/mongodb";
import type { SystemConfig } from "@/lib/types";
import { runNotificationDispatch } from "./dispatcher";

const intervals = { reminders: 15_000, modules: 60_000, backups: 60_000 };
type Lane = keyof typeof intervals;
const runtime = globalThis as typeof globalThis & {
  lifeosWorkers?: NodeJS.Timeout[];
};

// Independent timers keep a large digest or slow endpoint from blocking the
// next reminder scan. Replicas compete for each slot in MongoDB. The delivery
// ledger still arbitrates overlapping manual calls and individual retries.
export async function tick(lane: Lane, at?: Date) {
  const now = at ?? new Date();
  const db = await getDb();
  if (lane === "backups") {
    await runBackup(db);
    return;
  }
  const system = db.collection<SystemConfig>("system");
  const slot = Math.floor(now.getTime() / intervals[lane]);
  const path = "notificationWorker." + lane;
  const key = path + ".tick";
  const claimed = await system.updateOne(
    {
      _id: "global",
      "notificationSettings.enabled": true,
      $or: [{ [key]: { $lt: slot } }, { [key]: { $exists: false } }],
    },
    { $set: { [key]: slot } },
  );
  if (!claimed.modifiedCount) return;
  // Preserve the live clock for claims and sends unless a tick time was supplied.
  const summary = await runNotificationDispatch({
    lane,
    batchSize: 100,
    now: at,
  });
  const issues =
    (summary.sources_failed?.length ?? 0) +
    summary.deliveries_dead_lettered +
    summary.deliveries_failed +
    summary.items_skipped;
  await system.updateOne(
    { _id: "global", [key]: slot },
    {
      $set: { [path + ".at"]: now.toISOString(), [path + ".issues"]: issues },
    },
  );
  return summary;
}
export function startNotificationWorker() {
  if (runtime.lifeosWorkers) return;
  runtime.lifeosWorkers = (Object.keys(intervals) as Lane[]).map((lane) => {
    let running = false;
    async function run() {
      if (running) return;
      running = true;
      try {
        await tick(lane);
      } catch {
        console.error(
          "[Notifications] Worker check failed. Check database and delivery settings.",
        );
      } finally {
        running = false;
      }
    }
    const timer = setInterval(run, intervals[lane]);
    timer.unref();
    void run();
    return timer;
  });
}

export function workerHealth(worker: SystemConfig["notificationWorker"]) {
  return {
    at:
      worker?.reminders?.at && worker?.modules?.at
        ? [worker.reminders.at, worker.modules.at].sort()[0]
        : undefined,
    issues: (worker?.reminders?.issues ?? 0) + (worker?.modules?.issues ?? 0),
  };
}
