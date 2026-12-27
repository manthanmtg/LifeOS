/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PUT } from "../route";
import { verifyToken } from "@/lib/auth";
import { cookies } from "next/headers";

const mocks = vi.hoisted(() => ({
  getDb: vi.fn(),
  getNotificationChannelById: vi.fn(),
  updateNotificationChannel: vi.fn(),
  toNotificationChannelDto: vi.fn(),
  isNotificationEncryptionReady: vi.fn(),
  encryptCredential: vi.fn(),
  decryptCredential: vi.fn(),
  testChannel: vi.fn(),
}));

vi.mock("@/lib/mongodb", () => ({
  getDb: mocks.getDb,
}));

vi.mock("@/lib/auth", () => ({
  verifyToken: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(),
}));

vi.mock("@/lib/notifications/repositories", () => ({
  getNotificationChannelById: mocks.getNotificationChannelById,
  updateNotificationChannel: mocks.updateNotificationChannel,
  deleteNotificationChannel: vi.fn(),
  toNotificationChannelDto: mocks.toNotificationChannelDto,
}));

vi.mock("@/lib/notifications/crypto", () => ({
  isNotificationEncryptionReady: mocks.isNotificationEncryptionReady,
  encryptCredential: mocks.encryptCredential,
  decryptCredential: mocks.decryptCredential,
}));

vi.mock("@/lib/notifications/channel-config", () => ({
  runtimeConfig: vi.fn((_type, value, chatId) => ({ value, chatId })),
  testChannel: mocks.testChannel,
}));

function request(body: unknown) {
  return new Request("http://localhost/api/notifications/channels/channel-id", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("PUT /api/notifications/channels/[id]", () => {
  const findOne = vi.fn().mockResolvedValue({ _id: "global" });
  const collection = vi.fn().mockReturnValue({ findOne });
  const db = { collection };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(cookies).mockResolvedValue({
      get: vi.fn().mockReturnValue({ value: "token" }),
    } as any);
    vi.mocked(verifyToken).mockResolvedValue({ role: "admin" } as any);
    mocks.getDb.mockResolvedValue(db);
    mocks.getNotificationChannelById.mockResolvedValue({
      _id: "channel-id",
      adapter_type: "telegram",
      name: "Telegram",
      enabled: true,
      config: { chat_id: "-1001234567890" },
      credentials: { ciphertext: "old" },
    });
    mocks.updateNotificationChannel.mockResolvedValue({
      _id: "channel-id",
      name: "Renamed",
      enabled: false,
    });
    mocks.toNotificationChannelDto.mockReturnValue({
      id: "channel-id",
      adapter_type: "telegram",
      name: "Renamed",
      enabled: false,
      has_credentials: true,
    });
    mocks.isNotificationEncryptionReady.mockReturnValue(true);
    mocks.decryptCredential.mockReturnValue("123456:secret");
    mocks.encryptCredential.mockReturnValue({ ciphertext: "new" });
    mocks.testChannel.mockResolvedValue({ chat_id: "-100999" });
  });

  it("skips querying system config when only name or enabled changes", async () => {
    const response = await PUT(request({ name: "Renamed", enabled: false }), {
      params: Promise.resolve({ id: "channel-id" }),
    });

    expect(response.status).toBe(200);
    expect(collection).not.toHaveBeenCalled();
    expect(findOne).not.toHaveBeenCalled();
    expect(mocks.updateNotificationChannel).toHaveBeenCalledWith(
      db,
      "channel-id",
      expect.objectContaining({ name: "Renamed", enabled: false }),
    );
  });

  it("loads system config when updating credentials or chat_id", async () => {
    const response = await PUT(request({ chat_id: "-100999" }), {
      params: Promise.resolve({ id: "channel-id" }),
    });

    expect(response.status).toBe(200);
    expect(collection).toHaveBeenCalledWith("system");
    expect(findOne).toHaveBeenCalledWith({ _id: "global" });
    expect(mocks.testChannel).toHaveBeenCalledTimes(1);
  });
});
