import { afterEach, describe, expect, it, vi } from "vitest";
import type { Db } from "mongodb";
import { serializeBackup } from "../export";

function database(data: Record<string, unknown[]>) {
  const find = vi.fn((name: string) => ({
    find: vi.fn(() => ({
      toArray: vi.fn().mockResolvedValue(data[name] ?? []),
    })),
  }));
  return { db: { collection: find } as unknown as Db, collection: find };
}

afterEach(() => vi.useRealTimers());

describe("serializeBackup", () => {
  it("exports collections with a timestamp and record count", async () => {
    vi.useFakeTimers().setSystemTime(new Date("2026-01-02T03:04:05Z"));
    const { db } = database({
      system: [{ title: "Home" }],
      content: [{ value: 1 }],
      metrics: [{ count: 2 }],
    });
    const result = await serializeBackup(db);
    expect(result.records).toBe(3);
    expect(result.exported_at).toBe("2026-01-02T03:04:05.000Z");
    expect(JSON.parse(result.json)).toEqual({
      version: "1.0",
      exported_at: result.exported_at,
      data: {
        system: [{ title: "Home" }],
        content: [{ value: 1 }],
        metrics: [{ count: 2 }],
      },
    });
  });

  it("exports empty collections", async () => {
    const result = await serializeBackup(database({}).db);
    expect(result.records).toBe(0);
    expect(JSON.parse(result.json).data).toEqual({
      system: [],
      content: [],
      metrics: [],
    });
  });

  it("redacts nested credentials without filtering values", async () => {
    const { db } = database({
      content: [
        {
          payload: {
            api_key: "key",
            refreshToken: "token",
            password: "pass",
            description: "password and token are words",
            nested: [{ webhook_url: "url", label: "kept" }],
          },
        },
      ],
    });
    const result = await serializeBackup(db);
    expect(JSON.parse(result.json).data.content).toEqual([
      {
        payload: {
          description: "password and token are words",
          nested: [{ label: "kept" }],
        },
      },
    ]);
  });

  it("removes crop sharing state from system records", async () => {
    const { db } = database({
      system: [
        {
          title: "Home",
          cropHistoryShare: {},
          cropHistoryShares: [],
          cropHistoryShareEpoch: "epoch",
        },
      ],
    });
    expect(JSON.parse((await serializeBackup(db)).json).data.system).toEqual([
      { title: "Home" },
    ]);
  });

  it("requests content without note sharing data", async () => {
    const find = vi.fn(() => ({ toArray: vi.fn().mockResolvedValue([]) }));
    const db = { collection: vi.fn(() => ({ find })) } as unknown as Db;
    await serializeBackup(db);
    expect(find).toHaveBeenCalledWith({}, { projection: { noteShare: 0 } });
  });

  it("formats JSON when requested and propagates database errors", async () => {
    expect((await serializeBackup(database({}).db, true)).json).toContain(
      '\n  "version"',
    );
    const db = {
      collection: () => ({
        find: () => ({
          toArray: () => Promise.reject(new Error("database unavailable")),
        }),
      }),
    } as unknown as Db;
    await expect(serializeBackup(db)).rejects.toThrow("database unavailable");
  });
});
