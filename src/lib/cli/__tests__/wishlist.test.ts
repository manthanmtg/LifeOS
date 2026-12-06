/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";
import {
  createWishlistAdapter,
  createWishlistItemAdapter,
} from "../adapters/wishlist";
import { CliApiError } from "../errors";
import { recordVersion } from "../version";
import { MockCollection, mockDb } from "./mongo-mock";

describe("wishlist cli adapters", () => {
  let content: MockCollection;
  let system: MockCollection;
  let db: any;
  let listAdapter: ReturnType<typeof createWishlistAdapter>;
  let itemAdapter: ReturnType<typeof createWishlistItemAdapter>;

  beforeEach(() => {
    content = new MockCollection();
    system = new MockCollection([
      {
        _id: "global",
        wishlistSettings: {
          defaultCurrency: "INR",
          numberFormat: "indian",
          categories: ["Tech", "Books"],
        },
      },
    ]);
    db = mockDb({ content, system });
    listAdapter = createWishlistAdapter();
    itemAdapter = createWishlistItemAdapter();
  });

  it("creates, filters, updates, and deletes wishlists while detaching items", async () => {
    const created = await listAdapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          title: "Desk Setup",
          occasion: "Home Office",
          budget: 1200,
          currency: "USD",
        },
      },
    });
    expect(created.status).toBe(201);
    const listId = created.data.id;

    await listAdapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          title: "Old List",
          currency: "EUR",
          is_archived: true,
        },
      },
    });

    const activeLists = await listAdapter.list({
      db,
      query: new URLSearchParams("archived=false&currency=USD"),
      body: null,
    });
    expect(activeLists.data).toHaveLength(1);
    expect((activeLists.data[0] as any).payload.title).toBe("Desk Setup");

    const item = await itemAdapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          list_id: listId,
          title: "Split Keyboard",
          price: 280,
          currency: "USD",
          priority: "must_have",
        },
      },
    });
    expect(item.status).toBe(201);

    await listAdapter.delete({
      db,
      query: new URLSearchParams(),
      id: listId,
      body: { version: created.data.version },
    });

    const refreshedItem = await itemAdapter.get({
      db,
      query: new URLSearchParams(),
      id: item.data.id,
      body: null,
    });
    expect((refreshedItem.data.payload as any).list_id).toBeUndefined();
  });

  it("rejects item creation with a non-existent list_id", async () => {
    await expect(
      itemAdapter.create({
        db,
        query: new URLSearchParams(),
        body: {
          input: {
            list_id: new ObjectId().toHexString(),
            title: "Orphan Target",
          },
        },
      }),
    ).rejects.toBeInstanceOf(CliApiError);
  });

  it("filters items, marks purchased, and moves items across lists with version checks", async () => {
    const listA = await listAdapter.create({
      db,
      query: new URLSearchParams(),
      body: { input: { title: "List A", currency: "USD", budget: 500 } },
    });
    const listB = await listAdapter.create({
      db,
      query: new URLSearchParams(),
      body: { input: { title: "List B", currency: "USD" } },
    });

    const item = await itemAdapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          list_id: listA.data.id,
          title: "Monitor Arm",
          price: 150,
          currency: "USD",
          priority: "high",
          store: "Amazon",
        },
      },
    });

    const filtered = await itemAdapter.list({
      db,
      query: new URLSearchParams(
        `list_id=${listA.data.id}&priority=high&store=Amazon`,
      ),
      body: null,
    });
    expect(filtered.data).toHaveLength(1);

    const moved = await itemAdapter.move({
      db,
      query: new URLSearchParams(),
      id: item.data.id,
      body: {
        version: item.data.version,
        input: { list_id: listB.data.id },
      },
    });
    expect((moved.data.payload as any).list_id).toBe(listB.data.id);

    const detached = await itemAdapter.move({
      db,
      query: new URLSearchParams(),
      id: item.data.id,
      body: {
        version: moved.data.version,
        input: { list_id: null },
      },
    });
    expect((detached.data.payload as any).list_id).toBeUndefined();

    const purchased = await itemAdapter["mark-purchased"]({
      db,
      query: new URLSearchParams(),
      id: item.data.id,
      body: {
        version: detached.data.version,
        input: {
          purchased_price: 135,
          purchased_at: "2026-12-06T00:00:00.000Z",
        },
      },
    });
    expect((purchased.data.payload as any).status).toBe("purchased");
    expect((purchased.data.payload as any).purchased_price).toBe(135);
    expect((purchased.data.payload as any).purchased_at).toBe(
      "2026-12-06T00:00:00.000Z",
    );
  });

  it("computes scoped summary and updates settings with optimistic concurrency", async () => {
    const list = await listAdapter.create({
      db,
      query: new URLSearchParams(),
      body: { input: { title: "Travel", budget: 1000, currency: "USD" } },
    });
    await itemAdapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          list_id: list.data.id,
          title: "Carry-on Bag",
          price: 250,
          currency: "USD",
          priority: "must_have",
        },
      },
    });

    const summary = await listAdapter.summary({
      db,
      query: new URLSearchParams(),
      body: { input: { list_id: list.data.id } },
    });
    expect(summary.data.activeCount).toBe(1);
    expect(summary.data.budgetSummary).toEqual({
      budget: 1000,
      currency: "USD",
      estimated: 250,
      remaining: 750,
    });

    const settingsGet = await listAdapter["settings-get"]({
      db,
      query: new URLSearchParams(),
      body: null,
    });
    expect(settingsGet.data.settings.defaultCurrency).toBe("INR");

    const settingsUpdated = await listAdapter["settings-update"]({
      db,
      query: new URLSearchParams(),
      body: {
        version: settingsGet.data.version,
        input: { defaultCurrency: "USD", numberFormat: "western" },
      },
    });
    expect(settingsUpdated.data.settings.defaultCurrency).toBe("USD");

    await expect(
      listAdapter["settings-update"]({
        db,
        query: new URLSearchParams(),
        body: {
          version: settingsGet.data.version,
          input: { defaultCurrency: "EUR" },
        },
      }),
    ).rejects.toBeInstanceOf(CliApiError);
  });

  it("rejects stale versions when unassigning via move", async () => {
    const list = await listAdapter.create({
      db,
      query: new URLSearchParams(),
      body: { input: { title: "Gear" } },
    });
    const item = await itemAdapter.create({
      db,
      query: new URLSearchParams(),
      body: { input: { title: "Tripod", list_id: list.data.id } },
    });
    const staleVersion = recordVersion({
      payload: { title: "Changed elsewhere" },
      is_public: false,
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
    });
    await expect(
      itemAdapter.move({
        db,
        query: new URLSearchParams(),
        id: item.data.id,
        body: { version: staleVersion, input: { list_id: null } },
      }),
    ).rejects.toBeInstanceOf(CliApiError);
    expect(vi.isMockFunction(vi.fn())).toBe(true);
  });
});
