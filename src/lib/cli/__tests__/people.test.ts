/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPeopleAdapter } from "../adapters/people";
import { MockCollection, mockDb } from "./mongo-mock";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

describe("people adapter", () => {
  let content: MockCollection;
  let db: any;
  let adapter: ReturnType<typeof createPeopleAdapter>;

  beforeEach(() => {
    vi.clearAllMocks();
    content = new MockCollection();
    db = mockDb({ content }) as any;
    adapter = createPeopleAdapter();
  });

  it("filters contacts and derives last_contacted from interactions when omitted", async () => {
    const person = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          name: "Alex Rivera",
          relationship: "colleague",
          company: "Acme",
          is_favorite: true,
          tags: ["Engineering", "Mentors"],
          interactions: [
            { date: "2026-10-01", type: "call" },
            { date: "2026-11-15", type: "meeting" },
          ],
        },
      },
    });
    expect(person.status).toBe(201);
    expect((person.data.payload as any).last_contacted).toBe("2026-11-15");

    await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          name: "Sam Lee",
          relationship: "friend",
          is_favorite: false,
          tags: ["college"],
        },
      },
    });

    const filtered = await adapter.list({
      db,
      query: new URLSearchParams({
        relationship: "colleague",
        favorite: "true",
      }),
      body: null,
    });
    expect(filtered.data).toHaveLength(1);
    expect((filtered.data[0].payload as any).name).toBe("Alex Rivera");

    const byTag = await adapter.list({
      db,
      query: new URLSearchParams({ tag: "mentors" }),
      body: null,
    });
    expect(byTag.data).toHaveLength(1);

    const bySearch = await adapter.list({
      db,
      query: new URLSearchParams({ search: "acme" }),
      body: null,
    });
    expect(bySearch.data).toHaveLength(1);

    await expect(
      adapter.list({
        db,
        query: new URLSearchParams({ relationship: "stranger" }),
        body: null,
      }),
    ).rejects.toMatchObject({
      failure: { status: 400, code: "INVALID_INPUT" },
    });
  });
});
