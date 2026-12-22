import type {
  NotificationChannelDocument,
  NotificationAdapterType,
  TelegramRuntimeConfig,
} from "./contracts";
import type { WebhookConfig } from "./adapters/webhook";
import { getNotificationAdapter } from "./adapters/registry";
import { NotificationError } from "./errors";

type Config = TelegramRuntimeConfig | WebhookConfig;
export function runtimeConfig(
  type: NotificationAdapterType,
  secret: string,
  chatId?: string,
): Config {
  if (type !== "telegram") return { webhookUrl: secret };
  if (!chatId)
    throw new NotificationError("invalid_config", "Missing Telegram chat");
  return { botToken: secret, chatId };
}
export function channelConfig(
  channel: NotificationChannelDocument,
  secret: string,
): Config {
  return runtimeConfig(
    channel.adapter_type,
    secret,
    "chat_id" in channel.config ? channel.config.chat_id : undefined,
  );
}

// All creation, credential rotation and explicit tests use the same provider
// handshake. Persist only the non-secret metadata derived from a successful test.
export async function testChannel(
  type: NotificationAdapterType,
  config: Config,
): Promise<NotificationChannelDocument["config"]> {
  const result = await getNotificationAdapter(type).test(config);
  const destination_label = result.destination_label;
  return "chatId" in config
    ? {
        destination_label,
        chat_id: config.chatId,
        bot_username: result.provider_account_label.replace(/^@/, ""),
      }
    : { destination_label };
}
