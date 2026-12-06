/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createCompassAdapter } from "../adapters/compass";
import { MockCollection, mockDb } from "./mongo-mock";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

describe("compass adapter", () => {
  let content: MockCollection;
  let db: any;
  let adapter: ReturnType<typeof createCompassAdapter>;

  beforeEach(() => {
    vi.clearAllMocks();
    content = new MockCollection();
    db = mockDb({ content }) as any;
    adapter = createCompassAdapter();
  });

  it("filters tasks by status, priority, tag, and search and normalizes target_date", async () => {
    const task = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          title: "Ship CLI polish",
          status: "in_progress",
          priority: "p1",
          target_date: "2026-12-20",
          description: "Polish compass adapter",
          category_tags: ["CLI", "Q4"],
        },
      },
    });
    expect(task.status).toBe(201);
    expect((task.data.payload as any).target_date).toBe(
      "2026-12-20T00:00:00.000Z",
    );

    await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          title: "Refactor auth",
          status: "backlog",
          priority: "p3",
          category_tags: ["Security"],
        },
      },
    });

    const inProgress = await adapter.list({
      db,
      query: new URLSearchParams({ status: "in_progress", priority: "p1" }),
      body: null,
    });
    expect(inProgress.data).toHaveLength(1);
    expect((inProgress.data[0].payload as any).title).toBe("Ship CLI polish");

    const byTag = await adapter.list({
      db,
      query: new URLSearchParams({ tag: "q4" }),
      body: null,
    });
    expect(byTag.data).toHaveLength(1);

    const bySearch = await adapter.list({
      db,
      query: new URLSearchParams({ search: "compass adapter" }),
      body: null,
    });
    expect(bySearch.data).toHaveLength(1);

    await expect(
      adapter.list({
        db,
        query: new URLSearchParams({ status: "archived" }),
        body: null,
      }),
    ).rejects.toMatchObject({
      failure: { status: 400, code: "INVALID_INPUT" },
    });

    const updated = await adapter.update({
      db,
      id: task.data.id,
      query: new URLSearchParams(),
      body: {
        version: task.data.version,
        input: { target_date: "2026-12-25" },
      },
    });
    expect((updated.data.payload as any).target_date).toBe(
      "2026-12-25T00:00:00.000Z",
    );
  });
});
