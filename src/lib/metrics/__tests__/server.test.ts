// @vitest-environment node
import type { Db } from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/mongodb";
import { MockCollection, mockDb } from "@/lib/cli/__tests__/mongo-mock";
import { METRIC_VERSION } from "../contract";
import {
  contentOwner,
  recordContentMutation,
  recordMutation,
  recordOperation,
  withModuleAnalytics,
} from "../server";

const { afterMock, queued } = vi.hoisted(() => ({
  queued: [] as Array<() => Promise<void>>,
  afterMock: vi.fn((fn: () => Promise<void>) => {
    queued.push(fn);
  }),
}));

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: afterMock,
}));

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
}));

describe("metrics server", () => {
  let metrics: MockCollection;
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-29T22:35:00.000Z"));
    queued.length = 0;
    afterMock.mockReset();
    afterMock.mockImplementation((fn: () => Promise<void>) => {
      queued.push(fn);
    });
    metrics = new MockCollection();
    vi.mocked(getDb).mockReset();
    vi.mocked(getDb).mockResolvedValue(mockDb({ metrics }) as unknown as Db);
    warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    warnSpy.mockRestore();
  });

  describe("contentOwner", () => {
    it.each([
      ["expense_space_entry", "expense-spaces"],
      ["expense_space_document", "expense-spaces"],
      ["portfolio_resume", "portfolio"],
      ["fitness_bca", "fitness"],
      ["fitness_weigh_in", "fitness"],
      ["rain_entry", "rain-tracker"],
      ["bill_folder", "bills"],
      ["warranty_document", "warranty"],
      ["insurance_file", "insurance"],
      ["wishlist_item", "wishlist"],
    ])("maps auxiliary content type %s to %s", (contentType, owner) => {
      expect(contentOwner(contentType)).toBe(owner);
    });

    it("returns undefined for unknown content types", () => {
      expect(contentOwner("unknown_type")).toBeUndefined();
      expect(contentOwner("")).toBeUndefined();
    });
  });

  describe("recordOperation", () => {
    it("skips unknown modules, inherited object keys, and analytics itself", async () => {
      for (const mod of ["analytics", "nonexistent-module", "toString"]) {
        await recordOperation({
          source: "api",
          module: mod,
          resource: "test",
          action: "create",
        });
      }

      expect(getDb).not.toHaveBeenCalled();
      expect(metrics.docs).toEqual([]);
    });

    it("records CLI operations with normalized action, clamped duration, and optional error code", async () => {
      const insertOne = vi.fn().mockResolvedValue({ acknowledged: true });
      const explicitDb = {
        collection: vi.fn().mockReturnValue({ insertOne }),
      } as unknown as Db;

      await recordOperation(
        {
          source: "cli",
          module: "bills",
          resource: "bill",
          action: "move-folder",
          mode: "write",
          status: 409,
          durationMs: -15,
          errorCode: "CONFLICT",
        },
        explicitDb,
      );

      expect(getDb).not.toHaveBeenCalled();
      expect(explicitDb.collection).toHaveBeenCalledWith("metrics");
      expect(insertOne).toHaveBeenCalledWith(
        {
          module: "bills",
          action: "cli_move_folder",
          path: "/cli/bill/move-folder",
          device_type: "unknown",
          is_admin: true,
          metadata: {
            resource: "bill",
            action: "move-folder",
            mode: "write",
            status: 409,
            duration_ms: 0,
            error_code: "CONFLICT",
          },
          source: "cli",
          schema_version: METRIC_VERSION,
          timestamp: "2026-12-29T22:35:00.000Z",
        },
        { timeoutMS: 500 },
      );
    });

    it("omits error_code on CLI operations when absent", async () => {
      await recordOperation({
        source: "cli",
        module: "bills",
        resource: "bill",
        action: "list",
        mode: "read",
        status: 200,
        durationMs: 42,
      });

      expect(getDb).toHaveBeenCalledTimes(1);
      expect(metrics.docs).toHaveLength(1);
      expect(metrics.docs[0]).toMatchObject({
        source: "cli",
        module: "bills",
        action: "cli_list",
        path: "/cli/bill/list",
        is_admin: true,
        schema_version: METRIC_VERSION,
        timestamp: "2026-12-29T22:35:00.000Z",
        metadata: {
          resource: "bill",
          action: "list",
          mode: "read",
          status: 200,
          duration_ms: 42,
        },
      });
      expect(metrics.docs[0].metadata).not.toHaveProperty("error_code");
    });

    it("records API operations with resource-only metadata", async () => {
      await recordOperation({
        source: "api",
        module: "bills",
        resource: "bill_folder",
        action: "update",
      });

      expect(metrics.docs).toEqual([
        expect.objectContaining({
          source: "api",
          module: "bills",
          action: "update",
          path: "/api/bill_folder/update",
          is_admin: true,
          metadata: { resource: "bill_folder" },
          schema_version: METRIC_VERSION,
          timestamp: "2026-12-29T22:35:00.000Z",
        }),
      ]);
      expect(metrics.docs[0]).not.toHaveProperty("resource");
    });

    it("swallows database failures and logs a warning", async () => {
      vi.mocked(getDb).mockRejectedValueOnce(new Error("db offline"));

      await expect(
        recordOperation({
          source: "api",
          module: "bills",
          resource: "bills",
          action: "delete",
        }),
      ).resolves.toBeUndefined();

      expect(warnSpy).toHaveBeenCalledWith("Could not record module analytics");
    });

    it("swallows schema validation failures and logs a warning", async () => {
      await expect(
        recordOperation({
          source: "api",
          module: "bills",
          resource: "bills",
          action: "",
        }),
      ).resolves.toBeUndefined();

      expect(getDb).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledWith("Could not record module analytics");
    });
  });

  describe("recordMutation and recordContentMutation", () => {
    it("defaults resource to the module slug when queuing API mutations", async () => {
      recordMutation("bills", "create");

      expect(afterMock).toHaveBeenCalledTimes(1);
      for (const flush of queued) await flush();

      expect(metrics.docs).toMatchObject([
        {
          source: "api",
          module: "bills",
          action: "create",
          path: "/api/bills/create",
          metadata: { resource: "bills" },
        },
      ]);
    });

    it("swallows synchronous errors from after() outside a request context", () => {
      afterMock.mockImplementationOnce(() => {
        throw new Error("after called outside request scope");
      });

      expect(() => recordMutation("bills", "create")).not.toThrow();
    });

    it("queues content mutations only for known content types", async () => {
      recordContentMutation("unknown_module_type", "create");
      expect(afterMock).not.toHaveBeenCalled();

      recordContentMutation("warranty_document", "delete");
      expect(afterMock).toHaveBeenCalledTimes(1);
      for (const flush of queued) await flush();

      expect(metrics.docs).toMatchObject([
        {
          source: "api",
          module: "warranty",
          action: "delete",
          path: "/api/warranty_document/delete",
          metadata: { resource: "warranty_document" },
        },
      ]);
    });
  });

  describe("withModuleAnalytics", () => {
    it("returns the handler response and queues analytics only for ok responses", async () => {
      const okResponse = Response.json({ ok: true }, { status: 200 });
      const errResponse = Response.json({ ok: false }, { status: 500 });
      const handler = vi.fn(async (_id: string, res: Response) => res);
      const wrapped = withModuleAnalytics("bills", "update", handler);

      const first = await wrapped("id-1", errResponse);
      expect(first).toBe(errResponse);
      expect(handler).toHaveBeenCalledWith("id-1", errResponse);
      expect(afterMock).not.toHaveBeenCalled();

      const second = await wrapped("id-2", okResponse);
      expect(second).toBe(okResponse);
      expect(handler).toHaveBeenCalledWith("id-2", okResponse);
      expect(afterMock).toHaveBeenCalledTimes(1);

      for (const flush of queued) await flush();
      expect(metrics.docs).toMatchObject([
        { source: "api", module: "bills", action: "update" },
      ]);
    });

    it("propagates handler rejections without queuing analytics", async () => {
      const wrapped = withModuleAnalytics("bills", "create", async () => {
        throw new Error("handler boom");
      });

      await expect(wrapped()).rejects.toThrow("handler boom");
      expect(afterMock).not.toHaveBeenCalled();
    });
  });
});
