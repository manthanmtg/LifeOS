/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMaintenanceAdapter } from "../adapters/maintenance";
import { MockCollection, mockDb } from "./mongo-mock";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

describe("maintenance adapter", () => {
  let content: MockCollection;
  let db: any;
  let adapter: ReturnType<typeof createMaintenanceAdapter>;

  beforeEach(() => {
    vi.clearAllMocks();
    content = new MockCollection();
    db = mockDb({ content }) as any;
    adapter = createMaintenanceAdapter();
  });

  it("filters tasks and accepts calendar dates in log-completion", async () => {
    const task = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          name: "AC Filter",
          category: "hvac",
          service_type: "managed",
          priority: "high",
          frequency_months: 3,
          next_due: "2026-12-01",
          estimated_cost: 500,
          is_recurring: true,
          tags: ["HVAC", "Home"],
        },
      },
    });
    expect(task.status).toBe(201);

    await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          name: "Smoke Test",
          category: "home",
          service_type: "self",
          priority: "low",
          is_recurring: false,
          tags: ["safety"],
        },
      },
    });

    const hvac = await adapter.list({
      db,
      query: new URLSearchParams({
        category: "hvac",
        service_type: "managed",
        recurring: "true",
      }),
      body: null,
    });
    expect(hvac.data).toHaveLength(1);
    expect((hvac.data[0].payload as any).name).toBe("AC Filter");

    const byTag = await adapter.list({
      db,
      query: new URLSearchParams({ tag: "home" }),
      body: null,
    });
    expect(byTag.data).toHaveLength(1);

    const bySearch = await adapter.list({
      db,
      query: new URLSearchParams({ search: "filter" }),
      body: null,
    });
    expect(bySearch.data).toHaveLength(1);

    const completed = await adapter["log-completion"]({
      db,
      id: task.data.id,
      query: new URLSearchParams(),
      body: {
        version: task.data.version,
        input: { completed_at: "2026-12-06", cost: 450, vendor: "CoolAir" },
      },
    });
    expect((completed.data.payload as any).last_completed).toBe(
      "2026-12-06T00:00:00.000Z",
    );

    await expect(
      adapter.list({
        db,
        query: new URLSearchParams({ category: "unknown" }),
        body: null,
      }),
    ).rejects.toMatchObject({
      failure: { status: 400, code: "INVALID_INPUT" },
    });
  });

  it("rejects empty, whitespace, and oversized cursors in due-schedule", async () => {
    for (const cursor of ["", "   ", "a".repeat(513)]) {
      await expect(
        adapter["due-schedule"]({
          db,
          query: new URLSearchParams(),
          body: { input: { cursor } },
        }),
      ).rejects.toMatchObject({
        failure: { status: 422, code: "VALIDATION_FAILED" },
      });
    }
  });
});
