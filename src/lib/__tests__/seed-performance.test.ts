import { beforeEach, describe, expect, it, vi } from "vitest";

const { getDb, findOne, createIndex } = vi.hoisted(() => ({
  getDb: vi.fn(),
  findOne: vi.fn(),
  createIndex: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("../mongodb", () => ({ getDb }));
vi.mock("@/registry", () => ({ moduleRegistry: {} }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  findOne.mockResolvedValue({ _id: "global", moduleRegistry: {} });
  createIndex.mockResolvedValue("index");
  getDb.mockResolvedValue({ collection: () => ({ findOne, createIndex }) });
});

describe("system initialization", () => {
  it("shares initialization between concurrent and subsequent requests", async () => {
    const { ensureSystemConfig } = await import("../seed");
    await Promise.all([ensureSystemConfig(), ensureSystemConfig()]);
    await ensureSystemConfig();
    expect(getDb).toHaveBeenCalledTimes(1);
    expect(createIndex).toHaveBeenCalledTimes(17);
  });

  it("retries after initialization fails", async () => {
    getDb.mockRejectedValueOnce(new Error("unavailable"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { ensureSystemConfig } = await import("../seed");
    await ensureSystemConfig();
    await ensureSystemConfig();
    expect(getDb).toHaveBeenCalledTimes(2);
    log.mockRestore();
  });
});
