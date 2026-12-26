// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "mongodb";
import type { SystemConfig } from "@/lib/types";
import { moduleDestinations } from "../destinations";

vi.mock("../crypto", () => ({ isNotificationEncryptionReady: vi.fn() }));
vi.mock("../repositories", () => ({ listNotificationChannels: vi.fn() }));
import { isNotificationEncryptionReady } from "../crypto";
import { listNotificationChannels } from "../repositories";

const ids = ["aaaaaaaaaaaaaaaaaaaaaaaa", "bbbbbbbbbbbbbbbbbbbbbbbb"];
const db = {} as Db;
const config = (settings: object, registry = {}) =>
  ({
    notificationSettings: settings,
    moduleRegistry: registry,
  }) as SystemConfig;

beforeEach(() => {
  vi.mocked(isNotificationEncryptionReady).mockReturnValue(true);
  vi.mocked(listNotificationChannels).mockResolvedValue(
    ids.map((id, index) => ({
      _id: id,
      name: `Channel ${index}`,
      adapter_type: "telegram",
      enabled: index === 0,
      credentials: "secret",
    })) as never,
  );
});

describe("moduleDestinations", () => {
  it("returns permitted channel metadata without credentials", async () => {
    const result = await moduleDestinations(
      db,
      config({ enabled: true }),
      "person",
      "birthday",
    );
    expect(result).toEqual({
      global_enabled: true,
      module_enabled: true,
      channels: [
        {
          id: ids[0],
          name: "Channel 0",
          adapter_type: "telegram",
          enabled: true,
        },
        {
          id: ids[1],
          name: "Channel 1",
          adapter_type: "telegram",
          enabled: false,
        },
      ],
    });
  });

  it("disables encrypted channels when encryption is unavailable", async () => {
    vi.mocked(isNotificationEncryptionReady).mockReturnValue(false);
    const result = await moduleDestinations(
      db,
      config({ enabled: true }),
      "person",
      "birthday",
    );
    expect(result.global_enabled).toBe(false);
    expect(result.channels.every((channel) => !channel.enabled)).toBe(true);
  });

  it("allows inbox delivery without encryption when enabled for the route", async () => {
    vi.mocked(isNotificationEncryptionReady).mockReturnValue(false);
    const result = await moduleDestinations(
      db,
      config({ enabled: true, inbox: true }),
      "person",
      "birthday",
    );
    expect(result.global_enabled).toBe(true);
    expect(result.inbox).toBe(true);
  });

  it("intersects source and event channel restrictions", async () => {
    const result = await moduleDestinations(
      db,
      config({
        enabled: true,
        routes: {
          person: {
            enabled: true,
            channel_ids: ids,
            events: { birthday: { enabled: true, channel_ids: [ids[1]] } },
          },
        },
      }),
      "person",
      "birthday",
    );
    expect(result.channels.map((channel) => channel.id)).toEqual([ids[1]]);
  });

  it("honors disabled modules and event routes", async () => {
    const settings = {
      routes: {
        person: { enabled: true, events: { birthday: { enabled: false } } },
      },
    };
    expect(
      (await moduleDestinations(db, config(settings), "person", "birthday"))
        .module_enabled,
    ).toBe(false);
    expect(
      (
        await moduleDestinations(
          db,
          config({}, { people: { enabled: false } }),
          "person",
          "birthday",
        )
      ).module_enabled,
    ).toBe(false);
  });

  it("does not expose inbox when the source route disables it", async () => {
    const result = await moduleDestinations(
      db,
      config({
        enabled: true,
        inbox: true,
        routes: { person: { enabled: true, inbox: false } },
      }),
      "person",
      "birthday",
    );
    expect(result.inbox).toBeUndefined();
  });
});
