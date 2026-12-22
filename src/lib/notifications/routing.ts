import {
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
import { addDaysToCalendarDate, isCandidateDue } from "./time";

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
function validEvent(id: SourceId, event: string) {
  return sourceCatalog[id].events.some((pattern) =>
    pattern.endsWith("*")
      ? event.startsWith(pattern.slice(0, -1)) && event.length >= pattern.length
      : pattern === event,
  );
}
export async function collectPlan(
  context: NotificationSourceContext,
  sources: NotificationSource[],
  channels: NotificationChannelDocument[],
) {
  const entries: Array<{
    candidate: NotificationCandidate;
    channels: NotificationChannelDocument[];
  }> = [];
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
      const result = await source.collectCandidates(context);
      skipped += result.items_skipped;
      for (const item of result.candidates) {
        const parsed = NotificationCandidateSchema.safeParse(item);
        if (!parsed.success) {
          skipped++;
          continue;
        }
        const candidate = parsed.data;
        if (
          candidate.source.module_type !== id ||
          !validEvent(id, candidate.source.event) ||
          candidate.scheduled_date !==
            addDaysToCalendarDate(
              candidate.source.event_date,
              -candidate.offset_days,
            ) ||
          !(source.isDue ?? isCandidateDue)(
            candidate,
            context.settings,
            context.now,
          )
        ) {
          skipped++;
          continue;
        }
        entries.push({
          candidate,
          channels: destinations(candidate, route, channels),
        });
      }
    } catch {
      failed.push(id);
    }
  }
  return { entries, failed, skipped, scanned };
}
