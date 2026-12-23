import type {
  NotificationDeliveryDocument,
  NotificationMessage,
} from "./contracts";
import { isSourceId, sourceCatalog } from "./catalog";

// Only a configured origin may be used in messages, never an incoming Host.
export function appOrigin(value = process.env.LIFEOS_APP_ORIGIN) {
  if (!value) return;
  try {
    const url = new URL(value);
    if (
      ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash
    )
      return url.origin;
  } catch {
    return;
  }
}
export function localLink(
  item: Pick<NotificationDeliveryDocument, "source" | "message_snapshot">,
) {
  const id = item.source.module_type;
  const url = item.message_snapshot.url;
  return url?.startsWith("/admin/")
    ? url
    : isSourceId(id)
      ? "/admin/" + sourceCatalog[id].slug
      : "/admin";
}

export function externalMessage(
  rows: NotificationDeliveryDocument[],
  origin?: string,
): NotificationMessage {
  const first = rows[0];
  const base = appOrigin(origin ?? process.env.LIFEOS_APP_ORIGIN);
  if (rows.length === 1) {
    const { url, ...message } = first.message_snapshot;
    if (url && !url.startsWith("/")) return { ...message, url };
    return base ? { ...message, url: base + localLink(first) } : message;
  }
  return {
    title: "LifeOS · " + rows.length + " reminders",
    body: rows
      .map((row) => "• " + row.message_snapshot.title.slice(0, 150))
      .join("\n"),
    ...(base ? { url: base + "/admin" } : {}),
  };
}
