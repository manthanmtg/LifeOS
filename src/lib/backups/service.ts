import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { gzip } from "node:zlib";
import type { Db } from "mongodb";
import type { SystemConfig } from "@/lib/types";
import { restoring } from "@/lib/crop-history-sharing/state";
import { listEnabledNotificationChannels } from "@/lib/notifications/repositories";
import { NotificationError } from "@/lib/notifications/errors";
import { decryptCredential } from "@/lib/notifications/crypto";
import { recordInbox } from "@/lib/notifications/inbox";
import { sendTelegramDocument } from "@/lib/notifications/adapters/telegram";
import { MAX_ARCHIVE_JSON, serializeBackup } from "./export";
import { prepareRestore } from "./prepare";
import {
  defaults,
  nextBackup,
  type Overview,
  type Run,
  type Schedule,
} from "./schedule";

type State = {
  _id: string;
  schedule: Schedule;
  revision: string;
  nextAt: Date | null;
  attempts: number;
  leaseUntil?: Date;
  owner?: string;
};
const schedules = (db: Db) => db.collection<State>("backup_schedules");
const runs = (db: Db) => db.collection<Run & { expires: Date }>("backup_runs");
const workspace = (db: Db) =>
  db.collection<SystemConfig>("system").findOne({ _id: "global" });
const unlocked = (now: Date) => ({
  $or: [{ leaseUntil: { $exists: false } }, { leaseUntil: { $lte: now } }],
});
export class BackupError extends Error {}

async function channels(db: Db) {
  return (await listEnabledNotificationChannels(db)).flatMap((channel) => {
    const config = channel.config;
    if (
      channel.adapter_type !== "telegram" ||
      channel.last_test_status !== "success" ||
      !("chat_id" in config)
    )
      return [];
    // Bind approval to a specific chat and bot, even if the channel is edited in place.
    const id = createHash("sha256")
      .update(
        JSON.stringify([channel._id, config.chat_id, config.bot_username]),
      )
      .digest("hex");
    return [
      {
        id,
        label: channel.name + " · " + config.destination_label,
        config,
        credentials: channel.credentials,
      },
    ];
  });
}

export async function overview(db: Db): Promise<Overview> {
  // Completion writes history before releasing the lease. Read the lease first
  // so the final poll cannot see an idle worker with stale history.
  const state = await schedules(db).findOne({ _id: "global" });
  const [system, choices, history, last] = await Promise.all([
    workspace(db),
    channels(db),
    runs(db)
      .find({}, { projection: { _id: 0, expires: 0 } })
      .sort({ at: -1 })
      .limit(20)
      .toArray(),
    runs(db).findOne(
      { status: "sent" },
      { sort: { at: -1 }, projection: { _id: 0, expires: 0 } },
    ),
  ]);
  const worker = process.env.LIFEOS_NOTIFICATION_WORKER;
  const now = new Date();
  return {
    schedule: state?.schedule ?? {
      ...defaults,
      timezone: system?.notificationSettings?.timezone ?? "UTC",
    },
    revision: state?.revision ?? "",
    globalEnabled: !!system?.notificationSettings?.enabled,
    channels: choices.map(({ id, label }) => ({ id, label })),
    nextAt: state?.nextAt?.toISOString(),
    history,
    lastSent: last ?? undefined,
    busy: !!state?.leaseUntil && state.leaseUntil > now,
    interrupted: !!state?.leaseUntil && state.leaseUntil <= now,
    workerEnabled:
      worker === "on" ||
      (process.env.NODE_ENV === "production" && worker !== "off"),
  };
}

export async function saveSchedule(
  db: Db,
  schedule: Schedule,
  revision: string,
) {
  if (
    schedule.enabled &&
    !(await channels(db)).some((c) => c.id === schedule.destination)
  )
    throw new BackupError("Select an enabled, tested Telegram destination.");
  const now = new Date();
  const values = {
    schedule,
    revision: randomUUID(),
    nextAt: schedule.enabled ? nextBackup(schedule, now) : null,
    attempts: 0,
  };
  try {
    const result = await schedules(db).updateOne(
      {
        _id: "global",
        revision: revision || { $exists: false },
        ...unlocked(now),
      },
      { $set: values, $unset: { leaseUntil: "", owner: "" } },
      { upsert: !revision },
    );
    if (result.matchedCount || result.upsertedCount) return;
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
  }
  throw new BackupError(
    "A backup is running or the schedule changed. Refresh and try again.",
  );
}

async function upload(db: Db, state: State, run: Run) {
  const before = await workspace(db);
  if (!before?.notificationSettings?.enabled || (await restoring(db)))
    throw new BackupError("Delivery paused or restore in progress.");
  const file = await serializeBackup(db);
  if (Buffer.byteLength(file.json) > MAX_ARCHIVE_JSON)
    throw new BackupError("Backup exceeds the 128 MiB restore limit.");
  const prepared = prepareRestore(JSON.parse(file.json));
  if (prepared instanceof Response) {
    const issue = await prepared.json();
    throw new BackupError(
      issue.error.startsWith("Too many documents")
        ? issue.error
        : "Backup failed restore validation. Check your saved records.",
    );
  }
  const compressed = await promisify(gzip)(file.json);
  run.bytes = compressed.byteLength;
  run.records = file.records;
  const destination = (await channels(db)).find(
    (c) => c.id === state.schedule.destination,
  );
  if (!destination)
    throw new BackupError(
      "Destination unavailable or changed. Review and save the schedule.",
    );
  run.channel = destination.label;
  const system = await workspace(db);
  if (
    !system?.notificationSettings?.enabled ||
    (await restoring(db)) ||
    system.cropHistoryShareEpoch !== before.cropHistoryShareEpoch
  )
    throw new BackupError("Delivery paused or data restored. Try again.");
  const held = await schedules(db).findOne({
    _id: "global",
    owner: state.owner,
    leaseUntil: { $gt: new Date(Date.now() + 120_000) },
  });
  if (!held) throw new BackupError("Backup generation timed out.");
  const botToken = decryptCredential(destination.credentials, system);
  await sendTelegramDocument(
    { botToken, chatId: destination.config.chat_id },
    new Blob([new Uint8Array(compressed)], { type: "application/gzip" }),
    "lifeos-backup-" + file.exported_at.replace(/[:.]/g, "-") + ".json.gz",
    "LifeOS " +
      run.trigger +
      " backup · " +
      file.exported_at +
      "\n" +
      file.records +
      " records · JSON + gzip · Unencrypted",
    state.schedule.silent,
  );
}

function failure(error: unknown, run: Run) {
  if (error instanceof BackupError) return error.message;
  if (error instanceof NotificationError) {
    if (
      [
        "telegram_timeout",
        "telegram_network_error",
        "telegram_malformed_response",
      ].includes(error.code)
    ) {
      run.status = "uncertain";
      return "Delivery unconfirmed. Check Telegram before resending.";
    }
    if (error.code === "file_too_large") return error.message;
    if (error.code === "telegram_rate_limited")
      return "Telegram rate limit reached.";
    return "Delivery failed. Check the Telegram channel and credentials.";
  }
  return "Could not create the backup. Check database availability.";
}

// Scheduled and manual requests share a lease. Advance the due slot atomically
// before upload so a lost acknowledgement cannot trigger a duplicate send.
async function claimBackup(db: Db, manualRevision?: string) {
  const manual = manualRevision !== undefined;
  const now = new Date();
  const current = await schedules(db).findOne({ _id: "global" });
  if (
    !current?.schedule.enabled ||
    (manual && current.revision !== manualRevision)
  ) {
    if (manual)
      throw new BackupError("Refresh and save an enabled schedule first.");
    return;
  }
  if (!manual && (!current.nextAt || current.nextAt > now)) return;
  if (
    !(await workspace(db))?.notificationSettings?.enabled ||
    (await restoring(db))
  ) {
    if (manual)
      throw new BackupError(
        "Global notifications are paused or a restore is running.",
      );
    return;
  }
  const owner = randomUUID();
  const state = await schedules(db).findOneAndUpdate(
    {
      _id: "global",
      revision: current.revision,
      nextAt: current.nextAt,
      ...unlocked(now),
    },
    {
      $set: {
        owner,
        leaseUntil: new Date(now.getTime() + 600_000),
        ...(!manual
          ? { nextAt: nextBackup(current.schedule, now), attempts: 0 }
          : {}),
      },
    },
    { returnDocument: "after" },
  );
  if (!state) {
    if (manual)
      throw new BackupError(
        "Another backup started or settings changed. Refresh and try again.",
      );
    return;
  }
  return { state, now, owner, manual, attempts: current.attempts };
}

type Claim = NonNullable<Awaited<ReturnType<typeof claimBackup>>>;

export async function runBackup(db: Db) {
  const claim = await claimBackup(db);
  if (claim) return finishBackup(db, claim);
}

export async function reserveManualBackup(db: Db, revision: string) {
  const claim = await claimBackup(db, revision);
  if (!claim)
    throw new BackupError("Unable to start the backup. Refresh and try again.");
  return () => finishBackup(db, claim);
}

async function finishBackup(
  db: Db,
  { state, now, owner, manual, attempts }: Claim,
) {
  const run: Run = {
    at: now.toISOString(),
    trigger: manual ? "manual" : "scheduled",
    channel: "Telegram",
    status: "failed",
    message: "",
  };
  let retry: Date | undefined;
  try {
    await runs(db).createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
    try {
      await upload(db, state, run);
      run.status = "sent";
      run.message = "Delivered to Telegram.";
    } catch (error) {
      run.message = failure(error, run);
      if (
        !manual &&
        run.status === "failed" &&
        error instanceof NotificationError &&
        error.retryable &&
        attempts < 3
      ) {
        retry = new Date(
          Date.now() +
            1000 * Math.max(60 * 2 ** attempts, error.retryAfterSeconds ?? 0),
        );
        run.status = "retrying";
      }
    }
    await runs(db).insertOne({
      ...run,
      expires: new Date(now.getTime() + 90 * 86400000),
    });
    if (run.status === "failed" || run.status === "uncertain") {
      const date = run.at.slice(0, 10);
      await recordInbox(
        db,
        [
          {
            source: {
              module_type: "backup",
              document_id: owner,
              event: "failed",
              event_date: date,
            },
            scheduled_date: date,
            offset_days: 0,
            message: {
              title: "Backup needs attention",
              body: run.message,
              url: "/admin/settings?tab=data",
            },
          },
        ],
        now,
      );
    }
    return run;
  } finally {
    await schedules(db).updateOne(
      { _id: "global", owner },
      {
        $unset: { owner: "", leaseUntil: "" },
        ...(retry ? { $set: { nextAt: retry, attempts: attempts + 1 } } : {}),
      },
    );
  }
}
