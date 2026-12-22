// @vitest-environment node
import type { Db } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPeopleAdapter } from "../adapters/people";
import { MockCollection, mockDb } from "./mongo-mock";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

describe("people adapter", () => {
  let content: MockCollection;
  let db: Db;
  let adapter: ReturnType<typeof createPeopleAdapter>;

  beforeEach(() => {
    vi.clearAllMocks();
    content = new MockCollection();
    db = mockDb({ content }) as unknown as Db;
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
    expect(person.data.payload).toMatchObject({ last_contacted: "2026-11-15" });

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
    expect(filtered.data[0].payload).toMatchObject({ name: "Alex Rivera" });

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

    await expect(
      adapter.list({
        db,
        query: new URLSearchParams({ favorite: "maybe" }),
        body: null,
      }),
    ).rejects.toMatchObject({
      failure: { status: 400, code: "INVALID_INPUT" },
    });
  });

  it("derives last_contacted on update unless explicitly provided and enforces versions", async () => {
    const created = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: { input: { name: "Jordan Lee", relationship: "mentor" } },
    });
    const id = created.data.id;

    const derived = await adapter.update({
      db,
      id,
      query: new URLSearchParams(),
      body: {
        version: created.data.version,
        input: {
          interactions: [
            { date: "2026-09-10", type: "email" },
            { date: "2026-12-01", type: "call" },
          ],
        },
      },
    });
    expect(derived.data.payload).toMatchObject({
      last_contacted: "2026-12-01",
    });

    const explicit = await adapter.update({
      db,
      id,
      query: new URLSearchParams(),
      body: {
        version: derived.data.version,
        input: {
          interactions: [{ date: "2026-08-01", type: "message" }],
          last_contacted: "2026-12-10",
        },
      },
    });
    expect(explicit.data.payload).toMatchObject({
      last_contacted: "2026-12-10",
    });

    await expect(
      adapter.update({
        db,
        id,
        query: new URLSearchParams(),
        body: {
          version: created.data.version,
          input: { company: "Stale Co" },
        },
      }),
    ).rejects.toMatchObject({
      failure: { status: 409, code: "CONFLICT" },
    });

    const deleted = await adapter.delete({
      db,
      id,
      query: new URLSearchParams(),
      body: { version: explicit.data.version },
    });
    expect(deleted.data).toEqual({ id, deleted: true });
  });
});
