// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createHash, createHmac } from "node:crypto";
import { authorize, manage, withRestoreGuard } from "../state";
import { readReport } from "../read";
import { getDb } from "@/lib/mongodb";
import type { Db } from "mongodb";
vi.mock("@/lib/mongodb", () => ({ getDb: vi.fn() }));
beforeEach(() => {
  vi.stubEnv("JWT_SECRET", "test-key");
  vi.stubEnv("CROP_HISTORY_SHARING_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());
const cropId = "a.b";
function setup() {
  const crop = {
    id: cropId,
    name: "Coffee",
    sourceFields: [{ name: "Yield", id: "q", type: "number" }],
    calculatedFields: [],
    summaryFields: [],
    scheduleType: "yearly",
  };
  const registry = { enabled: true };
  const doc = {
    cropHistorySettings: {
      crops: [crop],
      sources: [{ id: "n", name: "North" }],
    },
    moduleRegistry: { "crop-history": registry },
    cropHistoryShareEpoch: "abc",
    cropHistoryShares: [] as Record<string, unknown>[],
  };
  const system = {
    findOne: vi.fn().mockResolvedValue(doc),
    updateOne: vi.fn().mockResolvedValue({ matchedCount: 1 }),
  };
  const control = {
    findOne: vi.fn().mockResolvedValue(null),
    insertOne: vi.fn(),
    deleteOne: vi.fn(),
  };
  const content = { findOne: vi.fn().mockResolvedValue({}), find: vi.fn() };
  const db = {
    collection: (name: string) =>
      name === "system" ? system : name === "content" ? content : control,
  } as unknown as Db;
  vi.mocked(getDb).mockResolvedValue(db);
  const create = async () => {
    const share = await manage(db, "POST", { cropId, includeNotes: false });
    const pair = system.updateOne.mock.calls.at(-1)![1].$push.cropHistoryShares;
    doc.cropHistoryShares = [pair];
    return {
      pair,
      share: share!,
      token: share!.spreadsheetPath!.split("/").pop()!,
    };
  };
  return { db, doc, registry, system, control, content, create };
}
it("binds a pair to its namespace, signing key, module and configured crop", async () => {
  const { db, doc, registry, create, system } = setup();
  const { token, pair, share } = await create();
  expect(token).toMatch(/^[\w-]{43}$/);
  expect(token).toBe(
    createHmac("sha256", "test-key")
      .update("crop-history-share:v1:" + pair.nonce)
      .digest("base64url"),
  );
  expect(pair.tokenHash).toBe(createHash("sha256").update(token).digest("hex"));
  expect(JSON.stringify(pair)).not.toContain(token);
  expect(share.easyReadPath).toBe(share.spreadsheetPath + "/easy");
  expect(await authorize(db, token)).toMatchObject({ includeNotes: false });
  expect(system.findOne.mock.lastCall?.[0]).toMatchObject({
    cropHistoryShares: {
      $elemMatch: { tokenHash: pair.tokenHash, paused: false },
    },
  });
  registry.enabled = false;
  expect(await authorize(db, token)).toBeNull();
  expect(await manage(db, "GET", { cropId })).toEqual(share);
  registry.enabled = true;
  pair.paused = true;
  expect(await authorize(db, token)).toBeNull();
  pair.paused = false;
  doc.cropHistorySettings.crops[0].name = "Updated";
  expect((await authorize(db, token))?.crop.name).toBe("Updated");
  vi.stubEnv("JWT_SECRET", "new-key");
  expect(await authorize(db, token)).toBeNull();
  expect(await manage(db, "GET", { cropId })).not.toHaveProperty(
    "easyReadPath",
  );
  vi.stubEnv("CROP_HISTORY_SHARING_ENABLED", "false");
  await expect(manage(db, "GET", { cropId })).rejects.toMatchObject({
    status: 503,
  });
});
it("guards creation, update and replacement with atomic conditions", async () => {
  const { db, create, system, content, doc } = setup();
  content.findOne.mockResolvedValueOnce(null);
  await expect(create()).rejects.toMatchObject({ status: 422 });
  system.updateOne.mockResolvedValueOnce({ matchedCount: 0 });
  await expect(create()).rejects.toMatchObject({ status: 409 });
  const { share } = await create();
  expect(system.updateOne.mock.lastCall?.[0]).toMatchObject({
    "cropHistorySettings.crops.id": cropId,
    "cropHistoryShares.cropId": { $ne: cropId },
    cropHistoryShareEpoch: "abc",
  });
  const input = { cropId, revision: share.revision };
  const paused = await manage(db, "PATCH", {
    ...input,
    paused: true,
    includeNotes: true,
  });
  expect(paused).toMatchObject({ includeNotes: true, status: "paused" });
  expect(paused).not.toHaveProperty("easyReadPath");
  expect(paused!.revision).not.toBe(share.revision);
  expect(system.updateOne.mock.lastCall?.[0]).toMatchObject({
    cropHistoryShares: { $elemMatch: input },
  });
  await manage(db, "DELETE", input);
  expect(system.updateOne.mock.lastCall?.[1]).toEqual({
    $pull: { cropHistoryShares: input },
  });
  doc.cropHistoryShares = [];
  expect((await create()).share.easyReadPath).not.toBe(share.easyReadPath);
  await expect(manage(db, "DELETE", input)).rejects.toMatchObject({
    status: 409,
  });
});
it("cleans both sides of a failed restore and refuses overlapping restores", async () => {
  const { db, control, system } = setup();
  const replace = vi.fn().mockRejectedValue(new Error("failure"));
  await expect(withRestoreGuard(db, replace)).rejects.toThrow("failure");
  const epochs = system.updateOne.mock.calls.map(([, op]) => {
    expect(op.$set.cropHistoryShares).toEqual([]);
    return op.$set.cropHistoryShareEpoch;
  });
  expect(new Set(epochs).size).toBe(2);
  expect(control.deleteOne).toHaveBeenCalledOnce();
  control.insertOne.mockRejectedValue({ code: 11000 });
  await expect(withRestoreGuard(db, replace)).rejects.toMatchObject({
    status: 503,
  });
  expect(replace).toHaveBeenCalledOnce();
});
it("bounds the report, omits notes at query time and checks again after reading", async () => {
  const { content, create, control } = setup();
  const { token } = await create();
  const rows = ["2021", "2022", "2023", "2024", "2025"].map(
    (schedule_period) => ({
      payload: {
        crop_id: cropId,
        schedule_period,
        source_data: { n: { q: 30 } },
        summary_data: {},
        notes: "private",
      },
    }),
  );
  const limit = vi.fn().mockReturnThis();
  function read(result: unknown[], easy = true) {
    content.find
      .mockReturnValueOnce({ toArray: async () => rows })
      .mockReturnValueOnce({ limit, toArray: async () => result });
    return readReport(token, easy, {});
  }
  expect(JSON.stringify(await read(rows.slice(-2)))).not.toContain("private");
  expect(content.find.mock.calls[1][0]).toEqual({
    module_type: "crop_history",
    "payload.crop_id": cropId,
    "payload.schedule_period": { $in: ["2025", "2024"] },
  });
  expect(
    content.find.mock.calls[1][1].projection["payload.notes"],
  ).toBeUndefined();
  expect(limit).toHaveBeenCalledWith(3);
  expect(await read(rows.slice(-4), false)).toMatchObject({ name: "Coffee" });
  expect(limit).toHaveBeenCalledWith(5);
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(await read([rows[4], rows[4]])).toBe("error");
  expect(log).toHaveBeenCalledWith("[crop-history] SHARE_READ_FAILED");
  log.mockRestore();
  control.findOne
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ _id: "restore" });
  expect(await read(rows.slice(-2))).toBeNull();
});
