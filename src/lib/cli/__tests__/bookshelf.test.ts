/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createBookshelfAdapter } from "../adapters/bookshelf";
import { MockCollection, mockDb } from "./mongo-mock";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

describe("bookshelf adapter", () => {
  let content: MockCollection;
  let system: MockCollection;
  let db: any;
  let adapter: ReturnType<typeof createBookshelfAdapter>;

  beforeEach(() => {
    vi.clearAllMocks();
    content = new MockCollection();
    system = new MockCollection([
      {
        _id: "global",
        bookshelfSettings: { defaultStatus: "want_to_read", yearlyGoal: 12 },
      },
    ]);
    db = mockDb({ content, system }) as any;
    adapter = createBookshelfAdapter();
  });

  it("creates, filters, updates, tracks progress, and manages settings", async () => {
    const created = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          title: "Dune",
          author: "Frank Herbert",
          total_pages: 412,
          current_page: 0,
          rating: 5,
          started_at: "2026-12-01",
          tags: ["scifi", "classic"],
        },
      },
    });
    expect(created.status).toBe(201);
    const book = created.data as any;
    expect(book.payload.status).toBe("want_to_read");
    expect(book.payload.started_at).toBe("2026-12-01T00:00:00.000Z");

    const readingBook = (
      await adapter.create({
        db,
        query: new URLSearchParams(),
        body: {
          input: {
            title: "Clean Code",
            author: "Robert Martin",
            status: "reading",
            total_pages: 464,
            current_page: 50,
            tags: ["software"],
          },
        },
      })
    ).data as any;
    expect(readingBook.payload.started_at).toBeTruthy();

    await expect(
      adapter.create({
        db,
        query: new URLSearchParams(),
        body: {
          input: {
            title: "Too Far",
            author: "Someone",
            total_pages: 100,
            current_page: 120,
          },
        },
      }),
    ).rejects.toMatchObject({ failure: { code: "VALIDATION_FAILED" } });

    const byStatus = await adapter.list({
      db,
      query: new URLSearchParams("status=reading"),
      body: null,
    });
    expect((byStatus.data as any[]).map((r) => r.id)).toEqual([readingBook.id]);

    const byTag = await adapter.list({
      db,
      query: new URLSearchParams("tag=SciFi"),
      body: null,
    });
    expect((byTag.data as any[]).map((r) => r.id)).toEqual([book.id]);

    const byRating = await adapter.list({
      db,
      query: new URLSearchParams("rating=5"),
      body: null,
    });
    expect((byRating.data as any[]).map((r) => r.id)).toEqual([book.id]);

    const bySearch = await adapter.list({
      db,
      query: new URLSearchParams("search=herbert"),
      body: null,
    });
    expect((bySearch.data as any[]).map((r) => r.id)).toEqual([book.id]);

    await expect(
      adapter.list({
        db,
        query: new URLSearchParams("status=invalid"),
        body: null,
      }),
    ).rejects.toMatchObject({ failure: { code: "INVALID_INPUT" } });

    await expect(
      adapter.list({
        db,
        query: new URLSearchParams("rating=9"),
        body: null,
      }),
    ).rejects.toMatchObject({ failure: { code: "INVALID_INPUT" } });

    // update-progress advances want_to_read -> reading, then -> completed at total_pages
    const step1 = (
      await adapter["update-progress"]({
        db,
        id: book.id,
        query: new URLSearchParams(),
        body: { version: book.version, input: { current_page: 100 } },
      })
    ).data as any;
    expect(step1.payload.status).toBe("reading");

    const step2 = (
      await adapter["update-progress"]({
        db,
        id: book.id,
        query: new URLSearchParams(),
        body: { version: step1.version, input: { current_page: 412 } },
      })
    ).data as any;
    expect(step2.payload.status).toBe("completed");
    expect(step2.payload.finished_at).toBeTruthy();

    await expect(
      adapter["update-progress"]({
        db,
        id: book.id,
        query: new URLSearchParams(),
        body: { version: step2.version, input: { current_page: 999 } },
      }),
    ).rejects.toMatchObject({ failure: { code: "VALIDATION_FAILED" } });

    const partialUpdate = (
      await adapter.update({
        db,
        id: book.id,
        query: new URLSearchParams(),
        body: {
          version: step2.version,
          input: { finished_at: "2026-12-06", notes: "Great reread" },
        },
      })
    ).data as any;
    expect(partialUpdate.payload.finished_at).toBe("2026-12-06T00:00:00.000Z");
    expect(partialUpdate.payload.notes).toBe("Great reread");

    const settings = (
      await adapter["settings-get"]({
        db,
        query: new URLSearchParams(),
        body: null,
      })
    ).data as any;
    expect(settings.settings).toEqual({
      defaultStatus: "want_to_read",
      yearlyGoal: 12,
    });

    const updatedSettings = (
      await adapter["settings-update"]({
        db,
        query: new URLSearchParams(),
        body: {
          version: settings.version,
          input: { defaultStatus: "reading", yearlyGoal: 24 },
        },
      })
    ).data as any;
    expect(updatedSettings.settings).toEqual({
      defaultStatus: "reading",
      yearlyGoal: 24,
    });

    await expect(
      adapter["settings-update"]({
        db,
        query: new URLSearchParams(),
        body: {
          version: settings.version,
          input: { yearlyGoal: 30 },
        },
      }),
    ).rejects.toMatchObject({ failure: { code: "CONFLICT" } });
  });
});
