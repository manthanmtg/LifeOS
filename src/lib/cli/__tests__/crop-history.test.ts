/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createCropHistoryAdapter } from "../adapters/crop-history";
import { MockCollection, mockDb } from "./mongo-mock";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

describe("crop-history adapter", () => {
  let content: MockCollection;
  let db: any;
  let adapter: ReturnType<typeof createCropHistoryAdapter>;

  beforeEach(() => {
    vi.clearAllMocks();
    content = new MockCollection();
    db = mockDb({ content }) as any;
    adapter = createCropHistoryAdapter();
  });

  it("filters crop history records by crop_id, schedule_period, and search", async () => {
    await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          crop_id: "wheat-2026",
          schedule_period: "2026-Q4",
          notes: "Initial sowing in north plot",
          summary_data: { yield_kg: 1200 },
        },
      },
    });
    await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          crop_id: "rice-2026",
          schedule_period: "2026-Q3",
          notes: "Monsoon harvest",
        },
      },
    });

    const filtered = await adapter.list({
      db,
      query: new URLSearchParams({
        crop_id: "wheat-2026",
        schedule_period: "2026-Q4",
      }),
      body: null,
    });
    expect(filtered.data).toHaveLength(1);
    expect((filtered.data[0].payload as any).crop_id).toBe("wheat-2026");

    const bySearch = await adapter.list({
      db,
      query: new URLSearchParams({ search: "north plot" }),
      body: null,
    });
    expect(bySearch.data).toHaveLength(1);

    await expect(
      adapter.list({
        db,
        query: new URLSearchParams({ bogus: "x" }),
        body: null,
      }),
    ).rejects.toMatchObject({
      failure: { status: 400, code: "INVALID_INPUT" },
    });
  });
});
