/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHealthAdapter } from "../adapters/health";
import { MockCollection, mockDb } from "./mongo-mock";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

describe("health adapter", () => {
  let content: MockCollection;
  let db: any;
  let adapter: ReturnType<typeof createHealthAdapter>;

  beforeEach(() => {
    vi.clearAllMocks();
    content = new MockCollection();
    db = mockDb({ content }) as any;
    adapter = createHealthAdapter();
  });

  it("filters profiles by type and search while keeping list summaries lightweight", async () => {
    const alex = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          name: "Alex",
          type: "self",
          blood_group: "O+",
          date_of_birth: "1995-04-12",
          allergies: ["pollen"],
          medications: [{ id: "m1", name: "Vitamin D" }],
        },
      },
    });
    expect(alex.status).toBe(201);
    expect((alex.data.payload as any).date_of_birth).toBe(
      "1995-04-12T00:00:00.000Z",
    );

    await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          name: "Bruno",
          type: "pet",
          relation: "Golden Retriever",
          tags: ["vaccinated"],
        },
      },
    });

    const pets = await adapter.list({
      db,
      query: new URLSearchParams({ type: "pet" }),
      body: null,
    });
    expect(pets.data).toHaveLength(1);
    expect(pets.data[0].payload).toEqual({ name: "Bruno", type: "pet" });

    const searched = await adapter.list({
      db,
      query: new URLSearchParams({ search: "pollen" }),
      body: null,
    });
    expect(searched.data).toHaveLength(1);
    expect(searched.data[0].payload).toEqual({ name: "Alex", type: "self" });

    await expect(
      adapter.list({
        db,
        query: new URLSearchParams({ type: "invalid" }),
        body: null,
      }),
    ).rejects.toMatchObject({
      failure: { status: 400, code: "INVALID_INPUT" },
    });

    const updated = await adapter.update({
      db,
      id: alex.data.id,
      query: new URLSearchParams(),
      body: {
        version: alex.data.version,
        input: { date_of_birth: "1995-04-13" },
      },
    });
    expect((updated.data.payload as any).date_of_birth).toBe(
      "1995-04-13T00:00:00.000Z",
    );
    expect((updated.data.payload as any).medications).toHaveLength(1);
  });
});
