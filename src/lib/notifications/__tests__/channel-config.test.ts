import { beforeEach, describe, expect, it, vi } from "vitest";

import type { NotificationChannelDocument } from "../contracts";
import { NotificationError } from "../errors";
import { channelConfig, runtimeConfig, testChannel } from "../channel-config";

const mockTest = vi.fn();
const mockGetNotificationAdapter = vi.fn(() => ({ test: mockTest }));

vi.mock("../adapters/registry", () => ({
  getNotificationAdapter: (...args: unknown[]) =>
    mockGetNotificationAdapter(...args),
}));

const baseChannel: Omit<
  NotificationChannelDocument,
  "adapter_type" | "name" | "config"
> = {
  enabled: true,
  credentials: {
    version: 1,
    algorithm: "aes-256-gcm",
    iv: "iv-hex",
    auth_tag: "tag-hex",
    ciphertext: "cipher-hex",
  },
  last_tested_at: "2026-12-26T00:00:00.000Z",
  last_test_status: "success",
  created_at: "2026-12-26T00:00:00.000Z",
  updated_at: "2026-12-26T00:00:00.000Z",
};

describe("runtimeConfig", () => {
  it("builds telegram runtime config when chatId is provided", () => {
    expect(runtimeConfig("telegram", "bot-secret", "123456")).toEqual({
      botToken: "bot-secret",
      chatId: "123456",
    });
  });

  it("throws invalid_config for telegram when chatId is undefined", () => {
    try {
      runtimeConfig("telegram", "bot-secret");
      expect.unreachable("expected NotificationError to be thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(NotificationError);
      expect((error as NotificationError).code).toBe("invalid_config");
      expect((error as NotificationError).message).toBe(
        "Missing Telegram chat",
      );
    }
  });

  it("throws invalid_config for telegram when chatId is empty", () => {
    expect(() => runtimeConfig("telegram", "bot-secret", "")).toThrow(
      NotificationError,
    );
  });

  it("builds webhook runtime config for discord and ignores chatId", () => {
    expect(
      runtimeConfig(
        "discord",
        "https://discord.com/api/webhooks/1/abc",
        "ignored-chat",
      ),
    ).toEqual({
      webhookUrl: "https://discord.com/api/webhooks/1/abc",
    });
  });

  it("builds webhook runtime config for slack", () => {
    expect(
      runtimeConfig("slack", "https://hooks.slack.com/services/T/B/X"),
    ).toEqual({
      webhookUrl: "https://hooks.slack.com/services/T/B/X",
    });
  });
});

describe("channelConfig", () => {
  it("extracts chat_id for telegram channels", () => {
    const channel: NotificationChannelDocument = {
      ...baseChannel,
      adapter_type: "telegram",
      name: "Personal Telegram",
      config: {
        chat_id: "-100999",
        bot_username: "lifeos_bot",
        destination_label: "Home Chat",
      },
    };

    expect(channelConfig(channel, "bot-token")).toEqual({
      botToken: "bot-token",
      chatId: "-100999",
    });
  });

  it("throws invalid_config for telegram channel missing chat_id", () => {
    const channel: NotificationChannelDocument = {
      ...baseChannel,
      adapter_type: "telegram",
      name: "Broken Telegram",
      config: {
        destination_label: "Missing Chat",
      },
    };

    expect(() => channelConfig(channel, "bot-token")).toThrow(
      NotificationError,
    );
  });

  it("builds webhook config for discord channels", () => {
    const channel: NotificationChannelDocument = {
      ...baseChannel,
      adapter_type: "discord",
      name: "Alerts Discord",
      config: {
        destination_label: "Discord Webhook",
      },
    };

    expect(
      channelConfig(channel, "https://discord.com/api/webhooks/2/xyz"),
    ).toEqual({
      webhookUrl: "https://discord.com/api/webhooks/2/xyz",
    });
  });

  it("builds webhook config for slack channels", () => {
    const channel: NotificationChannelDocument = {
      ...baseChannel,
      adapter_type: "slack",
      name: "Alerts Slack",
      config: {
        destination_label: "Slack Webhook",
      },
    };

    expect(
      channelConfig(channel, "https://hooks.slack.com/services/A/B/C"),
    ).toEqual({
      webhookUrl: "https://hooks.slack.com/services/A/B/C",
    });
  });
});

describe("testChannel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("persists telegram metadata and strips a leading @ from bot_username", async () => {
    mockTest.mockResolvedValue({
      destination_label: "Family Group",
      provider_account_label: "@lifeos_bot",
    });

    const result = await testChannel("telegram", {
      botToken: "bot-token",
      chatId: "-10042",
    });

    expect(mockGetNotificationAdapter).toHaveBeenCalledWith("telegram");
    expect(mockTest).toHaveBeenCalledWith({
      botToken: "bot-token",
      chatId: "-10042",
    });
    expect(result).toEqual({
      destination_label: "Family Group",
      chat_id: "-10042",
      bot_username: "lifeos_bot",
    });
  });

  it("keeps bot_username unchanged when provider_account_label has no leading @", async () => {
    mockTest.mockResolvedValue({
      destination_label: "DM",
      provider_account_label: "lifeos_bot",
    });

    const result = await testChannel("telegram", {
      botToken: "bot-token",
      chatId: "42",
    });

    expect(result).toEqual({
      destination_label: "DM",
      chat_id: "42",
      bot_username: "lifeos_bot",
    });
  });

  it("returns only destination_label for discord and slack webhooks", async () => {
    mockTest.mockResolvedValue({
      destination_label: "#alerts",
      provider_account_label: "LifeOS Webhook",
    });

    await expect(
      testChannel("discord", {
        webhookUrl: "https://discord.com/api/webhooks/3/def",
      }),
    ).resolves.toEqual({ destination_label: "#alerts" });

    expect(mockGetNotificationAdapter).toHaveBeenCalledWith("discord");

    await expect(
      testChannel("slack", {
        webhookUrl: "https://hooks.slack.com/services/1/2/3",
      }),
    ).resolves.toEqual({ destination_label: "#alerts" });

    expect(mockGetNotificationAdapter).toHaveBeenCalledWith("slack");
  });

  it("propagates adapter handshake errors", async () => {
    const adapterError = new NotificationError(
      "auth_failed",
      "Invalid bot token",
    );
    mockTest.mockRejectedValue(adapterError);

    await expect(
      testChannel("telegram", { botToken: "bad-token", chatId: "42" }),
    ).rejects.toBe(adapterError);
  });
});
