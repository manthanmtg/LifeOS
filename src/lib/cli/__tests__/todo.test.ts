/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTodoAdapter } from "../adapters/todo";
import { MockCollection, mockDb } from "./mongo-mock";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

describe("todo adapter", () => {
  let content: MockCollection;
  let db: any;
  let adapter: ReturnType<typeof createTodoAdapter>;

  beforeEach(() => {
    vi.clearAllMocks();
    content = new MockCollection();
    db = mockDb({ content }) as any;
    adapter = createTodoAdapter();
  });

  it("normalizes due_date, auto-sets completed_at, and filters tasks", async () => {
    const task = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          title: "Renew passport",
          notes: "Check photo specs",
          priority: "high",
          due_date: "2026-12-20",
        },
      },
    });
    expect(task.status).toBe(201);
    expect((task.data.payload as any).due_date).toBe(
      "2026-12-20T00:00:00.000Z",
    );
    expect((task.data.payload as any).priority).toBe("high");

    await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          title: "Buy stamps",
          priority: "low",
          completed: true,
        },
      },
    });

    const highPriority = await adapter.list({
      db,
      query: new URLSearchParams({ priority: "high" }),
      body: null,
    });
    expect(highPriority.data).toHaveLength(1);
    expect((highPriority.data[0].payload as any).title).toBe("Renew passport");

    await expect(
      adapter.list({
        db,
        query: new URLSearchParams({ priority: "urgent" }),
        body: null,
      }),
    ).rejects.toMatchObject({
      failure: { status: 400, code: "INVALID_INPUT" },
    });

    const openTasks = await adapter.list({
      db,
      query: new URLSearchParams({
        completed: "false",
        from: "2026-12-19",
        to: "2026-12-21",
      }),
      body: null,
    });
    expect(openTasks.data).toHaveLength(1);
    expect((openTasks.data[0].payload as any).title).toBe("Renew passport");

    const searched = await adapter.list({
      db,
      query: new URLSearchParams({ search: "photo specs" }),
      body: null,
    });
    expect(searched.data).toHaveLength(1);

    const completed = await adapter.update({
      db,
      id: task.data.id,
      query: new URLSearchParams(),
      body: {
        version: task.data.version,
        input: { completed: true, priority: "medium" },
      },
    });
    expect((completed.data.payload as any).completed).toBe(true);
    expect((completed.data.payload as any).priority).toBe("medium");
    expect(typeof (completed.data.payload as any).completed_at).toBe("string");

    await expect(
      adapter.list({
        db,
        query: new URLSearchParams({ completed: "maybe" }),
        body: null,
      }),
    ).rejects.toMatchObject({
      failure: { status: 400, code: "INVALID_INPUT" },
    });
  });
});
