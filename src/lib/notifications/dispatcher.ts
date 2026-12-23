import { recordInbox } from "./inbox";
import { externalMessage } from "./messages";
import { collectPlan } from "./routing";
import { channelConfig } from "./channel-config";
import { keyForChannel } from "./delivery-key";
import type { SystemConfig } from "@/lib/types";
import { getDb } from "../mongodb";

import {
  NOTIFICATION_BATCH_SIZE,
  NOTIFICATION_MAX_BATCH_SIZE,
  NOTIFICATION_SEND_CONCURRENCY,
  type NotificationDeliveryDocument,
  type NotificationMessage,
  type NotificationDispatchSummary,
  ZERO_NOTIFICATION_DISPATCH_SUMMARY,
} from "./contracts";
import { decryptCredential, isNotificationEncryptionReady } from "./crypto";
import { getNotificationAdapter } from "./adapters/registry";
import { toNotificationError } from "./errors";
import { NotificationSettingsSchema } from "./schemas";
import {
  claimNextNotificationDelivery,
  ensureNotificationIndexes,
  getNotificationChannelById,
  listEnabledNotificationChannels,
  markNotificationDeliveryDeadLetter,
  markNotificationDeliveryFailed,
  markNotificationDeliverySent,
  materializeCandidateDeliveries,
} from "./repositories";
import { currentWishTitle } from "./sources/wishlist";
import { currentReminderTitle } from "./sources/reminders";
import { notificationSources } from "./sources/registry";

function createSummary(): NotificationDispatchSummary {
  return { ...ZERO_NOTIFICATION_DISPATCH_SUMMARY };
}

function clampBatchSize(batchSize: number | undefined): number {
  const requested =
    typeof batchSize === "number" && Number.isInteger(batchSize)
      ? batchSize
      : NOTIFICATION_BATCH_SIZE;
  return Math.min(Math.max(requested, 1), NOTIFICATION_MAX_BATCH_SIZE);
}

function readNotificationSettings(systemConfig: SystemConfig) {
  const parsed = NotificationSettingsSchema.safeParse(
    systemConfig.notificationSettings ?? {},
  );
  return parsed.success ? parsed.data : NotificationSettingsSchema.parse({});
}

async function processWithConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
) {
  let nextIndex = 0;
  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    async () => {
      while (nextIndex < items.length) {
        const item = items[nextIndex];
        nextIndex += 1;
        await worker(item);
      }
    },
  );

  await Promise.all(workers);
}

// Each member retains its own claim, retry and acknowledgement. A digest
// cannot gather records from a different destination or bypass its rules.
async function sendGroup(
  db: Awaited<ReturnType<typeof getDb>>,
  rows: NotificationDeliveryDocument[],
  now: Date,
  summary: NotificationDispatchSummary,
  systemConfig: SystemConfig,
) {
  const channel = await getNotificationChannelById(db, rows[0].channel_id);
  const active: NotificationDeliveryDocument[] = [];
  for (const delivery of rows) {
    let inactive: [string, string] | undefined;
    if (!channel)
      inactive = ["channel_not_found", "Notification channel no longer exists"];
    else if (!channel.enabled)
      inactive = ["channel_disabled", "Notification channel is disabled"];
    else if (delivery.source.module_type === "reminder") {
      const title = await currentReminderTitle(
        db,
        delivery.source,
        now,
        String(delivery.channel_id),
      );
      if (title) delivery.message_snapshot.title = title;
      else
        inactive = [
          "reminder_inactive",
          "Reminder was removed, rescheduled or disabled",
        ];
    } else if (delivery.source.module_type === "wishlist_item") {
      const title = await currentWishTitle(db, delivery.source);
      if (title) delivery.message_snapshot.body = title;
      else inactive = ["wish_inactive", "Wish reminder is no longer active"];
    }
    if (inactive) {
      await markNotificationDeliveryDeadLetter(db, delivery, now, ...inactive);
      summary.deliveries_dead_lettered++;
    } else active.push(delivery);
  }
  if (!channel || !active.length) return;
  let result;
  try {
    const adapter = getNotificationAdapter(channel.adapter_type);
    result = await adapter.send(
      channelConfig(
        channel,
        decryptCredential(channel.credentials, systemConfig),
      ),
      externalMessage(
        active,
        systemConfig.notificationSettings?.appOrigin ?? undefined,
      ),
    );
  } catch (error) {
    for (const delivery of active) {
      const status = await markNotificationDeliveryFailed(
        db,
        delivery,
        toNotificationError(error),
        now,
      );
      if (status === "dead_letter") summary.deliveries_dead_lettered++;
      else summary.deliveries_failed++;
    }
    return;
  }
  // Acknowledgement failure is not a rejection by the provider.
  for (const delivery of active) {
    await markNotificationDeliverySent(
      db,
      delivery,
      now,
      result.external_message_id,
    );
    summary.deliveries_sent++;
  }
}

export async function runNotificationDispatch(options?: {
  now?: Date;
  batchSize?: number;
  lane?: "reminders" | "modules";
}): Promise<NotificationDispatchSummary> {
  const now = options?.now ?? new Date();
  const batchSize = clampBatchSize(options?.batchSize);
  const summary = createSummary();
  const db = await getDb();

  const systemConfig = await db
    .collection<SystemConfig>("system")
    .findOne({ _id: "global" });
  if (!systemConfig) return summary;

  const settings = readNotificationSettings(systemConfig);
  if (!settings.enabled) return summary;
  const encrypted = isNotificationEncryptionReady(systemConfig);
  if (!encrypted && !settings.inbox)
    throw new Error("Notification encryption unavailable");
  await ensureNotificationIndexes(db);

  const channels = encrypted ? await listEnabledNotificationChannels(db) : [];
  if (channels.length === 0 && !settings.inbox) return summary;

  const plan = await collectPlan(
    { db, now, settings, systemConfig },
    options?.lane
      ? notificationSources.filter(
          (s) =>
            (s.moduleType === "reminder") === (options.lane === "reminders"),
        )
      : notificationSources,
    channels,
  );
  summary.sources_scanned = plan.scanned;
  summary.sources_failed = plan.failed;
  summary.items_skipped = plan.skipped;
  summary.candidates_discovered = plan.entries.length;
  summary.unrouted = 0;
  // A queued retry may refer to a muted/deleted item or a previous route.
  // Only lease keys still authorized by this run's live module data.
  const messages = new Map<string, NotificationMessage>();
  const digestKeys = new Set<string>();
  const priorityKeys = new Set<string>();
  if (settings.inbox)
    summary.inbox_created = await recordInbox(
      db,
      plan.entries.filter((e) => e.inbox).map((e) => e.candidate),
      now,
    );
  for (const {
    candidate,
    channels: targets,
    inbox,
    digest,
    urgent,
  } of plan.entries) {
    if (!targets.length) {
      if (!inbox) summary.unrouted++;
      continue;
    }
    const result = await materializeCandidateDeliveries(
      db,
      candidate,
      targets,
      now,
    );
    summary.deliveries_created += result.created;
    summary.deliveries_deduplicated += result.deduplicated;
    for (const target of targets) {
      const key = keyForChannel(candidate, String(target._id));
      messages.set(key, candidate.message);
      if (digest) digestKeys.add(key);
      if (urgent || candidate.scheduled_at) priorityKeys.add(key);
    }
  }
  const normal = [...messages.keys()].filter((k) => !priorityKeys.has(k));
  let left = batchSize;
  for (const eligible of [[...priorityKeys], normal]) {
    let remaining = Math.min(left, eligible.length);
    // Do not lease an entire backlog in advance of slow providers.
    while (remaining > 0) {
      const groups: NotificationDeliveryDocument[][] = [];
      const digests = new Map<string, NotificationDeliveryDocument[]>();
      const size = Math.min(remaining, NOTIFICATION_BATCH_SIZE);
      for (let i = 0; i < size; i++) {
        const delivery = await claimNextNotificationDelivery(
          db,
          options?.now ?? new Date(),
          eligible,
        );
        if (!delivery) {
          remaining = 0;
          break;
        }
        const message = messages.get(delivery.dedupe_key);
        if (!message) throw new Error("Claimed an ineligible delivery");
        const row = { ...delivery, message_snapshot: message };
        const target = String(row.channel_id);
        if (digestKeys.has(row.dedupe_key)) {
          const group = digests.get(target) ?? [];
          if (!group.length) groups.push(group);
          group.push(row);
          digests.set(target, group);
        } else groups.push([row]);
        remaining--;
        left--;
      }
      await processWithConcurrency(
        groups,
        NOTIFICATION_SEND_CONCURRENCY,
        (group) =>
          sendGroup(
            db,
            group,
            options?.now ?? new Date(),
            summary,
            systemConfig,
          ),
      );
    }
  }
  await db
    .collection<SystemConfig>("system")
    .updateOne(
      { _id: "global" },
      { $max: { notificationLastDispatchAt: now.toISOString() } },
    );
  if (
    summary.deliveries_sent ||
    summary.deliveries_failed ||
    summary.deliveries_dead_lettered ||
    plan.failed.length
  )
    console.info("[Notifications] Dispatch summary", summary);
  return summary;
}
