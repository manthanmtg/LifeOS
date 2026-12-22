import type {
  NotificationAdapterType,
  TelegramRuntimeConfig,
  NotificationMessage,
} from "../contracts";
import { NotificationError } from "../errors";
import { telegramAdapter } from "./telegram";
import { webhookAdapter, type WebhookConfig } from "./webhook";

const adapters = {
  telegram: telegramAdapter,
  discord: webhookAdapter("discord"),
  slack: webhookAdapter("slack"),
} satisfies Record<NotificationAdapterType, unknown>;
type Config = TelegramRuntimeConfig | WebhookConfig;

export function getNotificationAdapter(type: NotificationAdapterType) {
  function mismatch(): never {
    throw new NotificationError(
      "invalid_config",
      "Channel configuration does not match provider",
    );
  }
  return {
    test(config: Config) {
      if (type === "telegram" && "botToken" in config)
        return adapters.telegram.test(config);
      if (type !== "telegram" && "webhookUrl" in config)
        return adapters[type].test(config);
      return mismatch();
    },
    send(config: Config, message: NotificationMessage) {
      if (type === "telegram" && "botToken" in config)
        return adapters.telegram.send(config, message);
      if (type !== "telegram" && "webhookUrl" in config)
        return adapters[type].send(config, message);
      return mismatch();
    },
  };
}
