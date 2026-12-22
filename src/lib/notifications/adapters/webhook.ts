import type { NotificationAdapter, NotificationMessage } from "../contracts";
import { NotificationError } from "../errors";
import { webhookSchemas } from "../schemas";
import { providers } from "../catalog";

type Provider = keyof typeof webhookSchemas;
export interface WebhookConfig {
  webhookUrl: string;
}
export function webhookAdapter(
  type: Provider,
): NotificationAdapter<WebhookConfig> {
  const label = providers[type];
  async function post(
    { webhookUrl }: WebhookConfig,
    message: NotificationMessage,
  ) {
    const url = webhookSchemas[type].safeParse(webhookUrl);
    if (!url.success)
      throw new NotificationError(
        "invalid_webhook",
        `Invalid ${label} webhook URL`,
      );
    const text = [message.title, message.body, message.url]
      .filter(Boolean)
      .join("\n\n");
    const payload =
      type === "discord"
        ? {
            content: text.slice(0, 2000),
            allowed_mentions: { parse: [] },
            flags: 4,
          }
        : {
            text: text
              .replaceAll("&", "&amp;")
              .replaceAll("<", "&lt;")
              .replaceAll(">", "&gt;"),
            mrkdwn: false,
            unfurl_links: false,
            unfurl_media: false,
          };
    let response: Response;
    try {
      response = await fetch(url.data, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      throw new NotificationError(
        "webhook_unreachable",
        `Could not reach ${label}`,
        { retryable: true },
      );
    }
    if (!response.ok) {
      const limited = response.status === 429;
      throw new NotificationError(
        limited ? "rate_limited" : "webhook_rejected",
        `${label} rejected the message (HTTP ${response.status})`,
        {
          retryable:
            limited || response.status >= 500 || response.status === 408,
          retryAfterSeconds: limited
            ? Number(response.headers.get("retry-after")) || undefined
            : undefined,
        },
      );
    }
    return {};
  }
  return {
    type,
    send: post,
    async test(config) {
      await post(config, {
        title: "LifeOS notification test",
        body: "This channel can receive reminders.",
      });
      return {
        provider_account_label: label,
        destination_label: `${label} webhook`,
      };
    },
  };
}
