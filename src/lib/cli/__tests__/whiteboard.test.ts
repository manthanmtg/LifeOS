// @vitest-environment node
import type { Db } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createWhiteboardAdapter } from "../adapters/whiteboard";
import { MockCollection, mockDb } from "./mongo-mock";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

describe("whiteboard adapter", () => {
  let content: MockCollection;
  let db: Db;
  let adapter: ReturnType<typeof createWhiteboardAdapter>;

  beforeEach(() => {
    vi.clearAllMocks();
    content = new MockCollection();
    db = mockDb({ content }) as unknown as Db;
    adapter = createWhiteboardAdapter();
  });

  it("filters whiteboards by favorite, color, tag, public, and search", async () => {
    const board = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          name: "System Architecture",
          description: "Service map",
          color_label: "blue",
          is_favorite: true,
          tags: ["Design", "Infra"],
        },
      },
    });
    await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          name: "Scratchpad",
          color_label: "none",
          is_favorite: false,
          tags: ["draft"],
        },
      },
    });

    await adapter["set-visibility"]({
      db,
      id: board.data.id,
      query: new URLSearchParams(),
      body: { version: board.data.version, input: { is_public: true } },
    });

    const favorites = await adapter.list({
      db,
      query: new URLSearchParams({ favorite: "true", color: "blue" }),
      body: null,
    });
    expect(favorites.data).toHaveLength(1);
    expect((favorites.data[0].payload as { name: string }).name).toBe(
      "System Architecture",
    );

    const byTag = await adapter.list({
      db,
      query: new URLSearchParams({ tag: "infra", public: "true" }),
      body: null,
    });
    expect(byTag.data).toHaveLength(1);

    const bySearch = await adapter.list({
      db,
      query: new URLSearchParams({ search: "service map" }),
      body: null,
    });
    expect(bySearch.data).toHaveLength(1);

    await expect(
      adapter.list({
        db,
        query: new URLSearchParams({ color: "magenta" }),
        body: null,
      }),
    ).rejects.toMatchObject({
      failure: { status: 400, code: "INVALID_INPUT" },
    });
  });
});
