// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotificationError } from "../../errors";
import type {
  NotificationMessage,
  TelegramRuntimeConfig,
} from "../../contracts";
import type { WebhookConfig } from "../webhook";

const mocks = vi.hoisted(() => ({
  telegram: {
    test: vi.fn(),
    send: vi.fn(),
  },
  discord: {
    test: vi.fn(),
    send: vi.fn(),
  },
  slack: {
    test: vi.fn(),
    send: vi.fn(),
  },
}));

vi.mock("../telegram", () => ({
  telegramAdapter: mocks.telegram,
}));

vi.mock("../webhook", () => ({
  webhookAdapter: (provider: "discord" | "slack") => mocks[provider],
}));

import { getNotificationAdapter } from "../registry";

const telegramConfig: TelegramRuntimeConfig = {
  botToken: "123456:example-token",
  chatId: "987654",
};

const webhookConfig: WebhookConfig = {
  webhookUrl: "https://hooks.slack.com/services/T123/B123/example-secret",
};

const message: NotificationMessage = {
  title: "Reminder",
  body: "Check your schedule",
};

describe("getNotificationAdapter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("dispatches telegram test and send calls to the telegram adapter", async () => {
    mocks.telegram.test.mockResolvedValueOnce({ botUsername: "lifeos_bot" });
    mocks.telegram.send.mockResolvedValueOnce({
      providerMessageId: "tg-msg-1",
    });

    const adapter = getNotificationAdapter("telegram");
    await expect(adapter.test(telegramConfig)).resolves.toEqual({
      botUsername: "lifeos_bot",
    });
    await expect(adapter.send(telegramConfig, message)).resolves.toEqual({
      providerMessageId: "tg-msg-1",
    });

    expect(mocks.telegram.test).toHaveBeenCalledWith(telegramConfig);
    expect(mocks.telegram.send).toHaveBeenCalledWith(telegramConfig, message);
    expect(mocks.discord.test).not.toHaveBeenCalled();
    expect(mocks.slack.test).not.toHaveBeenCalled();
  });

  it("dispatches discord test and send calls to the discord webhook adapter", async () => {
    mocks.discord.test.mockResolvedValueOnce({ ok: true });
    mocks.discord.send.mockResolvedValueOnce({ providerMessageId: "dc-1" });

    const adapter = getNotificationAdapter("discord");
    await expect(adapter.test(webhookConfig)).resolves.toEqual({ ok: true });
    await expect(adapter.send(webhookConfig, message)).resolves.toEqual({
      providerMessageId: "dc-1",
    });

    expect(mocks.discord.test).toHaveBeenCalledWith(webhookConfig);
    expect(mocks.discord.send).toHaveBeenCalledWith(webhookConfig, message);
    expect(mocks.slack.test).not.toHaveBeenCalled();
    expect(mocks.slack.send).not.toHaveBeenCalled();
    expect(mocks.telegram.test).not.toHaveBeenCalled();
  });

  it("dispatches slack test and send calls to the slack webhook adapter", async () => {
    mocks.slack.test.mockResolvedValueOnce({ ok: true });
    mocks.slack.send.mockResolvedValueOnce({ providerMessageId: "sl-1" });

    const adapter = getNotificationAdapter("slack");
    await expect(adapter.test(webhookConfig)).resolves.toEqual({ ok: true });
    await expect(adapter.send(webhookConfig, message)).resolves.toEqual({
      providerMessageId: "sl-1",
    });

    expect(mocks.slack.test).toHaveBeenCalledWith(webhookConfig);
    expect(mocks.slack.send).toHaveBeenCalledWith(webhookConfig, message);
    expect(mocks.discord.test).not.toHaveBeenCalled();
    expect(mocks.discord.send).not.toHaveBeenCalled();
    expect(mocks.telegram.test).not.toHaveBeenCalled();
  });

  it("rejects webhook config for telegram test and send", () => {
    const adapter = getNotificationAdapter("telegram");

    expect(() => adapter.test(webhookConfig)).toThrow(NotificationError);
    expect(() => adapter.test(webhookConfig)).toThrow(
      "Channel configuration does not match provider",
    );
    expect(() => adapter.send(webhookConfig, message)).toThrow(
      expect.objectContaining({ code: "invalid_config" }),
    );
    expect(mocks.telegram.test).not.toHaveBeenCalled();
    expect(mocks.telegram.send).not.toHaveBeenCalled();
  });

  it("rejects telegram config for discord and slack test and send", () => {
    for (const provider of ["discord", "slack"] as const) {
      const adapter = getNotificationAdapter(provider);

      expect(() => adapter.test(telegramConfig)).toThrow(
        expect.objectContaining({
          code: "invalid_config",
          message: "Channel configuration does not match provider",
        }),
      );
      expect(() => adapter.send(telegramConfig, message)).toThrow(
        expect.objectContaining({
          code: "invalid_config",
          message: "Channel configuration does not match provider",
        }),
      );
    }

    expect(mocks.discord.test).not.toHaveBeenCalled();
    expect(mocks.discord.send).not.toHaveBeenCalled();
    expect(mocks.slack.test).not.toHaveBeenCalled();
    expect(mocks.slack.send).not.toHaveBeenCalled();
  });
});
