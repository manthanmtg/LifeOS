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

async function processDelivery(
  db: Awaited<ReturnType<typeof getDb>>,
  delivery: NotificationDeliveryDocument,
  now: Date,
  summary: NotificationDispatchSummary,
  systemConfig: SystemConfig,
) {
  const channel = await getNotificationChannelById(db, delivery.channel_id);
  if (!channel) {
    await markNotificationDeliveryDeadLetter(
      db,
      delivery,
      now,
      "channel_not_found",
      "Notification channel no longer exists",
    );
    summary.deliveries_dead_lettered += 1;
    return;
  }

  if (!channel.enabled) {
    await markNotificationDeliveryDeadLetter(
      db,
      delivery,
      now,
      "channel_disabled",
      "Notification channel is disabled",
    );
    summary.deliveries_dead_lettered += 1;
    return;
  }

  let result;
  try {
    if (delivery.source.module_type === "reminder") {
      const title =
        systemConfig.moduleRegistry?.reminders?.enabled === false
          ? undefined
          : await currentReminderTitle(db, delivery.source);
      if (!title) {
        await markNotificationDeliveryDeadLetter(
          db,
          delivery,
          now,
          "reminder_inactive",
          "Reminder was removed, rescheduled or disabled",
        );
        summary.deliveries_dead_lettered += 1;
        return;
      }
      delivery.message_snapshot.title = title;
    }
    // A queued delivery can outlive a wish or its original reminder date.
    if (delivery.source.module_type === "wishlist_item") {
      const title =
        systemConfig.moduleRegistry?.wishlist?.enabled === false
          ? undefined
          : await currentWishTitle(db, delivery.source);
      if (!title) {
        await markNotificationDeliveryDeadLetter(
          db,
          delivery,
          now,
          "wish_inactive",
          "Wish reminder is no longer active",
        );
        summary.deliveries_dead_lettered += 1;
        return;
      }
      delivery.message_snapshot.body = title;
    }
    const adapter = getNotificationAdapter(channel.adapter_type);
    result = await adapter.send(
      channelConfig(
        channel,
        decryptCredential(channel.credentials, systemConfig),
      ),
      delivery.message_snapshot,
    );
  } catch (error) {
    const status = await markNotificationDeliveryFailed(
      db,
      delivery,
      toNotificationError(error),
      now,
    );
    if (status === "dead_letter") {
      summary.deliveries_dead_lettered += 1;
    } else {
      summary.deliveries_failed += 1;
    }
    return;
  }
  // An acknowledgement write failure is not a provider rejection.
  await markNotificationDeliverySent(
    db,
    delivery,
    now,
    result.external_message_id,
  );
  summary.deliveries_sent++;
}

export async function runNotificationDispatch(options?: {
  now?: Date;
  batchSize?: number;
}): Promise<NotificationDispatchSummary> {
  const now = options?.now ?? new Date();
  const batchSize = clampBatchSize(options?.batchSize);
  const summary = createSummary();
  const db = await getDb();

  await ensureNotificationIndexes(db);

  const systemConfig = await db
    .collection<SystemConfig>("system")
    .findOne({ _id: "global" });
  if (!systemConfig) return summary;

  const settings = readNotificationSettings(systemConfig);
  if (!settings.enabled) return summary;
  if (!isNotificationEncryptionReady(systemConfig))
    throw new Error("Notification encryption unavailable");

  const channels = await listEnabledNotificationChannels(db);
  if (channels.length === 0) return summary;

  const plan = await collectPlan(
    { db, now, settings, systemConfig },
    notificationSources,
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
  for (const { candidate, channels: targets } of plan.entries) {
    if (!targets.length) {
      summary.unrouted++;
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
    for (const target of targets)
      messages.set(
        keyForChannel(candidate, String(target._id)),
        candidate.message,
      );
  }
  const eligibleKeys = [...messages.keys()];
  const claimed: NotificationDeliveryDocument[] = [];
  for (let i = 0; i < Math.min(batchSize, eligibleKeys.length); i += 1) {
    const delivery = await claimNextNotificationDelivery(
      db,
      options?.now ?? new Date(),
      eligibleKeys,
    );
    if (!delivery) break;
    const current = messages.get(delivery.dedupe_key);
    if (!current) throw new Error("Claimed an ineligible delivery");
    claimed.push({ ...delivery, message_snapshot: current });
  }

  await processWithConcurrency(
    claimed,
    NOTIFICATION_SEND_CONCURRENCY,
    async (delivery) => {
      await processDelivery(db, delivery, now, summary, systemConfig);
    },
  );

  await db
    .collection<SystemConfig>("system")
    .updateOne(
      { _id: "global" },
      { $max: { notificationLastDispatchAt: now.toISOString() } },
    );
  console.info("[Notifications] Dispatch summary", summary);
  return summary;
}
