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

  it("truncates duplicated whiteboard names to 100 chars and resets favorite/public", async () => {
    const longName = "A".repeat(100);
    const created = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          name: longName,
          color_label: "green",
          is_favorite: true,
        },
      },
    });
    await adapter["set-visibility"]({
      db,
      id: created.data.id,
      query: new URLSearchParams(),
      body: { version: created.data.version, input: { is_public: true } },
    });

    const copy = await adapter.duplicate({
      db,
      id: created.data.id,
      query: new URLSearchParams(),
      body: null,
    });
    expect(copy.data.is_public).toBe(false);
    expect((copy.data.payload as { is_favorite: boolean }).is_favorite).toBe(
      false,
    );
    expect((copy.data.payload as { name: string }).name).toBe(
      `Copy of ${longName}`.slice(0, 100),
    );
    expect((copy.data.payload as { name: string }).name).toHaveLength(100);
  });

  it("reports whiteboard resource on set-visibility record-not-found and validates inputs", async () => {
    const missingId = "507f1f77bcf86cd799439011";
    const version = "v1-" + "a".repeat(32);

    await expect(
      adapter["set-visibility"]({
        db,
        id: missingId,
        query: new URLSearchParams(),
        body: { version, input: { is_public: true } },
      }),
    ).rejects.toMatchObject({
      failure: {
        status: 404,
        code: "RECORD_NOT_FOUND",
        resource: "whiteboard",
      },
    });

    await expect(
      adapter["set-visibility"]({
        db,
        id: "not-an-id",
        query: new URLSearchParams(),
        body: { version, input: { is_public: true } },
      }),
    ).rejects.toMatchObject({
      failure: { status: 400, code: "INVALID_INPUT" },
    });

    await expect(
      adapter["set-visibility"]({
        db,
        id: missingId,
        query: new URLSearchParams(),
        body: { version, input: { is_public: "yes" } },
      }),
    ).rejects.toMatchObject({
      failure: { status: 400, code: "INVALID_INPUT" },
    });
  });
});
