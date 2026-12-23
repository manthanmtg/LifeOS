import { createHash } from "node:crypto";

interface DeliveryDedupeKeyParts {
  module_type: string;
  document_id: string;
  event: string;
  event_date: string;
  offset_days: number;
  channel_id: string;
}

export function buildDeliveryDedupeKey(parts: DeliveryDedupeKeyParts): string {
  const canonical = [
    parts.module_type,
    parts.document_id,
    parts.event,
    // Conditions without a stable occurrence date use a period or threshold
    // in the document/event identity. Rechecking the condition is idempotent.
    (parts.module_type === "vehicle" &&
      parts.event.startsWith("service_odometer:")) ||
    (["expense", "ai_usage"].includes(parts.module_type) &&
      [
        "budget_threshold",
        "overspending",
        "usage_limit",
        "quota_exhausted",
      ].includes(parts.event))
      ? ""
      : parts.event_date,
    String(parts.offset_days),
    parts.channel_id,
  ].join("\n");

  return createHash("sha256").update(canonical).digest("hex");
}

export function keyForChannel(
  candidate: import("./contracts").NotificationCandidate,
  channelId: string,
) {
  return buildDeliveryDedupeKey({
    ...candidate.source,
    offset_days: candidate.offset_days,
    channel_id: channelId,
  });
}
