import {
  eventEnabled,
  eventFamily,
  sourceCatalog,
  sourceRoute,
  isSourceId,
  type SourceId,
} from "./catalog";
import type {
  NotificationCandidate,
  NotificationChannelDocument,
  NotificationSourceContext,
  NotificationSource,
  SourceRoute,
} from "./contracts";
import { NotificationCandidateSchema } from "./schemas";
import {
  addDaysToCalendarDate,
  isCandidateDue,
  getCalendarDateInTimezone,
  inQuietHours,
  withDeliveryTime,
} from "./time";

export function moduleEnabled(
  systemConfig: NotificationSourceContext["systemConfig"],
  id: SourceId,
) {
  return (
    systemConfig.moduleRegistry?.[sourceCatalog[id].slug]?.enabled !== false
  );
}
export function destinations(
  candidate: NotificationCandidate,
  route: SourceRoute,
  channels: NotificationChannelDocument[],
) {
  return channels.filter((channel) => {
    const id = String(channel._id);
    return (
      route.enabled &&
      channel.enabled &&
      channel._id &&
      (!route.channel_ids || route.channel_ids.includes(id)) &&
      (!candidate.channel_ids || candidate.channel_ids.includes(id))
    );
  });
}
export async function collectPlan(
  context: NotificationSourceContext,
  sources: NotificationSource[],
  channels: NotificationChannelDocument[],
) {
  type Entry = {
    inbox?: boolean;
    digest?: boolean;
    urgent?: boolean;
    candidate: NotificationCandidate;
    channels: NotificationChannelDocument[];
  };
  const entries: Entry[] = [];
  const today = getCalendarDateInTimezone(
    context.now,
    context.settings.timezone,
  );
  const quiet = inQuietHours(context.settings, context.now);
  const failed: string[] = [];
  let skipped = 0,
    scanned = 0;
  for (const source of sources) {
    const id = source.moduleType;
    if (!isSourceId(id)) {
      failed.push(id);
      scanned++;
      continue;
    }
    const route = sourceRoute(context.settings, id);
    if (!moduleEnabled(context.systemConfig, id) || !route.enabled) continue;
    scanned++;
    try {
      const latest = new Map<string, Entry>();
      const settings = withDeliveryTime(context.settings, route.deliveryTime);
      const result = await source.collectCandidates({
        ...context,
        settings,
        includeSchedule: true,
      });
      skipped += result.items_skipped;
      for (const item of result.candidates) {
        const parsed = NotificationCandidateSchema.safeParse(item);
        if (!parsed.success) {
          skipped++;
          continue;
        }
        const candidate = parsed.data;
        const family = eventFamily(id, candidate.source.event);
        if (
          candidate.source.module_type !== id ||
          !family ||
          candidate.scheduled_date !==
            addDaysToCalendarDate(
              candidate.source.event_date,
              -candidate.offset_days,
            )
        ) {
          skipped++;
          continue;
        }
        if (!eventEnabled(id, route, family)) continue;
        const rule = route.events?.[family];
        const urgent = rule?.urgent ?? false;
        if (quiet && !urgent) continue;
        // Reserve today's calendar slot even before the chosen hour. This
        // avoids an early catch-up followed by an identical same-day alert.
        if (candidate.scheduled_date > today) continue;
        // Older catch-up offsets of the same occurrence must not send the
        // same "today" message alongside the most recent due offset.
        const key = JSON.stringify([
          id,
          candidate.source.document_id,
          candidate.source.event,
          candidate.source.event_date,
        ]);
        const previous = latest.get(key);
        if (previous && previous.candidate.offset_days <= candidate.offset_days)
          continue;
        latest.set(key, {
          candidate,
          channels: destinations(candidate, route, channels).filter(
            (c) =>
              !rule?.channel_ids || rule.channel_ids.includes(String(c._id)),
          ),
          inbox: !!settings.inbox && route.inbox !== false,
          digest:
            !!route.digest &&
            !candidate.scheduled_at &&
            !urgent &&
            id !== "reminder",
          urgent,
        });
      }
      const due = [...latest.values()].filter(({ candidate }) =>
        (source.isDue ?? isCandidateDue)(candidate, settings, context.now),
      );
      entries.push(...due);
    } catch {
      failed.push(id);
    }
  }
  const rank = (entry: Entry) =>
    entry.urgent ? 0 : entry.candidate.scheduled_at ? 1 : 2;
  entries.sort((a, b) => rank(a) - rank(b));
  return { entries, failed, skipped, scanned };
}
