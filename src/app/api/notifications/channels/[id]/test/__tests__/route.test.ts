// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "../route";
import type {
  NotificationChannelDocument,
  NotificationChannelDto,
} from "@/lib/notifications/contracts";

const mocks = vi.hoisted(() => ({
  requireNotificationAdmin: vi.fn(),
  getDb: vi.fn(),
  getNotificationChannelById: vi.fn(),
  updateNotificationChannel: vi.fn(),
  toNotificationChannelDto: vi.fn(),
  isNotificationEncryptionReady: vi.fn(),
  decryptCredential: vi.fn(),
  channelConfig: vi.fn(),
  testChannel: vi.fn(),
}));

vi.mock("@/lib/notifications/api-auth", () => ({
  requireNotificationAdmin: mocks.requireNotificationAdmin,
}));

vi.mock("@/lib/mongodb", () => ({
  getDb: mocks.getDb,
}));

vi.mock("@/lib/notifications/repositories", () => ({
  getNotificationChannelById: mocks.getNotificationChannelById,
  updateNotificationChannel: mocks.updateNotificationChannel,
  toNotificationChannelDto: mocks.toNotificationChannelDto,
}));

vi.mock("@/lib/notifications/crypto", () => ({
  isNotificationEncryptionReady: mocks.isNotificationEncryptionReady,
  decryptCredential: mocks.decryptCredential,
}));

vi.mock("@/lib/notifications/channel-config", () => ({
  channelConfig: mocks.channelConfig,
  testChannel: mocks.testChannel,
}));

const TEST_NOW = "2026-12-28T12:00:00.000Z";

function makeRequest(id = "channel-id") {
  return new Request(`http://localhost/api/notifications/channels/${id}/test`, {
    method: "POST",
  });
}

function makeChannel(
  overrides: Partial<NotificationChannelDocument> = {},
): NotificationChannelDocument {
  return {
    adapter_type: "telegram",
    name: "Alerts",
    enabled: true,
    config: {
      chat_id: "-1001234567890",
      bot_username: "lifeos_bot",
      destination_label: "Ops Group",
    },
    credentials: {
      version: 1,
      algorithm: "aes-256-gcm",
      iv: "iv",
      auth_tag: "tag",
      ciphertext: "secret",
    },
    last_tested_at: "2026-12-01T00:00:00.000Z",
    last_test_status: "success",
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeDto(
  overrides: Partial<NotificationChannelDto> = {},
): NotificationChannelDto {
  return {
    id: "channel-id",
    adapter_type: "telegram",
    name: "Alerts",
    enabled: true,
    config: {
      bot_username: "lifeos_bot",
      destination_label: "Ops Group",
      chat_id_hint: "7890",
    },
    has_credentials: true,
    last_tested_at: TEST_NOW,
    last_test_status: "success",
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: TEST_NOW,
    ...overrides,
  };
}

describe("POST /api/notifications/channels/[id]/test", () => {
  const systemConfig = { _id: "global" };
  const findOne = vi.fn();
  const collection = vi.fn();
  const db = { collection };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(TEST_NOW));
    vi.clearAllMocks();

    findOne.mockResolvedValue(systemConfig);
    collection.mockReturnValue({ findOne });
    mocks.requireNotificationAdmin.mockResolvedValue(true);
    mocks.getDb.mockResolvedValue(db);
    mocks.getNotificationChannelById.mockResolvedValue(makeChannel());
    mocks.isNotificationEncryptionReady.mockReturnValue(true);
    mocks.decryptCredential.mockReturnValue("123456:bot-token");
    mocks.channelConfig.mockReturnValue({
      botToken: "123456:bot-token",
      chatId: "-1001234567890",
    });
    mocks.testChannel.mockResolvedValue({
      destination_label: "Ops Group",
      chat_id: "-1001234567890",
      bot_username: "lifeos_bot",
    });
    mocks.updateNotificationChannel.mockResolvedValue(
      makeChannel({ last_tested_at: TEST_NOW, updated_at: TEST_NOW }),
    );
    mocks.toNotificationChannelDto.mockReturnValue(makeDto());
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns 401 when the caller is not an authenticated admin", async () => {
    mocks.requireNotificationAdmin.mockResolvedValue(false);

    const response = await POST(makeRequest(), {
      params: Promise.resolve({ id: "channel-id" }),
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      success: false,
      error: "Unauthorized",
    });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });

  it("returns 404 when the channel does not exist", async () => {
    mocks.getNotificationChannelById.mockResolvedValue(null);

    const response = await POST(makeRequest("missing-id"), {
      params: Promise.resolve({ id: "missing-id" }),
    });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      success: false,
      error: "Notification channel not found",
    });
    expect(collection).not.toHaveBeenCalled();
    expect(mocks.testChannel).not.toHaveBeenCalled();
  });

  it("returns 503 when notification encryption is not ready", async () => {
    mocks.isNotificationEncryptionReady.mockReturnValue(false);

    const response = await POST(makeRequest(), {
      params: Promise.resolve({ id: "channel-id" }),
    });

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      success: false,
      error: "NOTIFICATION_ENCRYPTION_KEY is required before testing channels",
    });
    expect(collection).toHaveBeenCalledWith("system");
    expect(findOne).toHaveBeenCalledWith({ _id: "global" });
    expect(mocks.decryptCredential).not.toHaveBeenCalled();
    expect(mocks.testChannel).not.toHaveBeenCalled();
  });

  it("persists refreshed metadata and returns 200 for a passing telegram test", async () => {
    const channel = makeChannel();
    const refreshedConfig = {
      destination_label: "Ops Group (Renamed)",
      chat_id: "-1001234567890",
      bot_username: "lifeos_v2_bot",
    };
    const dto = makeDto({
      config: {
        bot_username: "lifeos_v2_bot",
        destination_label: "Ops Group (Renamed)",
        chat_id_hint: "7890",
      },
    });
    mocks.getNotificationChannelById.mockResolvedValue(channel);
    mocks.testChannel.mockResolvedValue(refreshedConfig);
    mocks.toNotificationChannelDto.mockReturnValue(dto);

    const response = await POST(makeRequest(), {
      params: Promise.resolve({ id: "channel-id" }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, data: dto });
    expect(mocks.decryptCredential).toHaveBeenCalledWith(
      channel.credentials,
      systemConfig,
    );
    expect(mocks.channelConfig).toHaveBeenCalledWith(
      channel,
      "123456:bot-token",
    );
    expect(mocks.testChannel).toHaveBeenCalledWith("telegram", {
      botToken: "123456:bot-token",
      chatId: "-1001234567890",
    });
    expect(mocks.updateNotificationChannel).toHaveBeenCalledWith(
      db,
      "channel-id",
      {
        config: refreshedConfig,
        last_tested_at: TEST_NOW,
        last_test_status: "success",
        last_error: undefined,
        updated_at: TEST_NOW,
      },
    );
  });

  it("passes slack channel runtime config to testChannel", async () => {
    const slackChannel = makeChannel({
      adapter_type: "slack",
      name: "Slack Alerts",
      config: { destination_label: "#ops" },
    });
    const slackDto = makeDto({
      adapter_type: "slack",
      name: "Slack Alerts",
      config: { destination_label: "#ops" },
    });
    mocks.getNotificationChannelById.mockResolvedValue(slackChannel);
    mocks.decryptCredential.mockReturnValue("https://hooks.slack.com/test");
    mocks.channelConfig.mockReturnValue({
      webhookUrl: "https://hooks.slack.com/test",
    });
    mocks.testChannel.mockResolvedValue({ destination_label: "#ops" });
    mocks.toNotificationChannelDto.mockReturnValue(slackDto);

    const response = await POST(makeRequest("slack-id"), {
      params: Promise.resolve({ id: "slack-id" }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, data: slackDto });
    expect(mocks.testChannel).toHaveBeenCalledWith("slack", {
      webhookUrl: "https://hooks.slack.com/test",
    });
  });

  it("returns null data when the channel disappears before the success update", async () => {
    mocks.updateNotificationChannel.mockResolvedValue(null);

    const response = await POST(makeRequest(), {
      params: Promise.resolve({ id: "channel-id" }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, data: null });
    expect(mocks.toNotificationChannelDto).not.toHaveBeenCalled();
  });

  it("records the error message and returns 400 with the updated dto when testChannel throws an Error", async () => {
    const failedDto = makeDto({
      last_test_status: "failed",
      last_error: "Bot token revoked",
    });
    mocks.testChannel.mockRejectedValue(new Error("Bot token revoked"));
    mocks.toNotificationChannelDto.mockReturnValue(failedDto);

    const response = await POST(makeRequest(), {
      params: Promise.resolve({ id: "channel-id" }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      success: false,
      error: "Bot token revoked",
      details: failedDto,
    });
    expect(mocks.updateNotificationChannel).toHaveBeenCalledWith(
      db,
      "channel-id",
      {
        last_tested_at: TEST_NOW,
        last_test_status: "failed",
        last_error: "Bot token revoked",
        updated_at: TEST_NOW,
      },
    );
  });

  it("uses a fallback message when a non-Error value is thrown", async () => {
    mocks.decryptCredential.mockImplementation(() => {
      throw "bad cipher";
    });
    const failedDto = makeDto({
      last_test_status: "failed",
      last_error: "Connection test failed",
    });
    mocks.toNotificationChannelDto.mockReturnValue(failedDto);

    const response = await POST(makeRequest(), {
      params: Promise.resolve({ id: "channel-id" }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      success: false,
      error: "Connection test failed",
      details: failedDto,
    });
    expect(mocks.updateNotificationChannel).toHaveBeenCalledWith(
      db,
      "channel-id",
      {
        last_tested_at: TEST_NOW,
        last_test_status: "failed",
        last_error: "Connection test failed",
        updated_at: TEST_NOW,
      },
    );
  });

  it("omits details when the channel disappears before the failure update", async () => {
    mocks.testChannel.mockRejectedValue(new Error("Webhook returned 404"));
    mocks.updateNotificationChannel.mockResolvedValue(null);

    const response = await POST(makeRequest(), {
      params: Promise.resolve({ id: "channel-id" }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      success: false,
      error: "Webhook returned 404",
    });
    expect(mocks.toNotificationChannelDto).not.toHaveBeenCalled();
  });
});
