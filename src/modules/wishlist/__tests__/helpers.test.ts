import { describe, expect, it } from "vitest";
import {
  computeListCounts,
  computeWishlistMetrics,
  filterAndSortWishlistItems,
  formatWishlistMoney,
} from "../helpers";
import type { WishlistItem, WishlistList } from "../types";

const sampleLists: WishlistList[] = [
  {
    _id: "list-1",
    created_at: "2026-12-01T00:00:00.000Z",
    payload: {
      title: "Desk Setup",
      currency: "USD",
      budget: 1000,
      is_archived: false,
    },
  },
  {
    _id: "list-2",
    created_at: "2026-12-02T00:00:00.000Z",
    payload: {
      title: "Gifts",
      currency: "USD",
      is_archived: false,
    },
  },
];

const sampleItems: WishlistItem[] = [
  {
    _id: "item-1",
    created_at: "2026-12-01T10:00:00.000Z",
    payload: {
      list_id: "list-1",
      title: "Split Keyboard",
      status: "wanted",
      priority: "must_have",
      category: "Tech",
      price: 280,
      target_price: 290,
      currency: "USD",
      store: "Keychron",
      tags: ["ergonomic"],
    },
  },
  {
    _id: "item-2",
    created_at: "2026-12-02T10:00:00.000Z",
    payload: {
      list_id: "list-1",
      title: "Monitor Light Bar",
      status: "saved",
      priority: "low",
      category: "Tech",
      price: 100,
      currency: "USD",
      tags: [],
    },
  },
  {
    _id: "item-3",
    created_at: "2026-12-03T10:00:00.000Z",
    payload: {
      list_id: "list-2",
      title: "Espresso Tamper",
      status: "purchased",
      priority: "high",
      category: "Gifts",
      price: 45,
      purchased_price: 40,
      currency: "USD",
      recipient: "Alex",
      tags: ["coffee"],
    },
  },
  {
    _id: "item-4",
    created_at: "2026-12-04T10:00:00.000Z",
    payload: {
      title: "Unassigned Book",
      status: "wanted",
      priority: "medium",
      category: "Books",
      price: 500,
      currency: "INR",
      tags: [],
    },
  },
];

describe("wishlist helpers", () => {
  it("formats currency amounts using western and indian formats", () => {
    expect(formatWishlistMoney(150000, "INR", "indian")).toBe("₹1,50,000");
    expect(formatWishlistMoney(249.5, "USD", "western")).toBe("$249.50");
  });

  it("filters by list, status, search, and sorts by priority", () => {
    const activeAll = filterAndSortWishlistItems(sampleItems, {
      listId: "all",
      status: "active",
      priority: "all",
      category: "all",
      search: "",
      sortBy: "priority",
    });
    expect(activeAll.map((i) => i._id)).toEqual(["item-1", "item-4", "item-2"]);

    const list1Only = filterAndSortWishlistItems(sampleItems, {
      listId: "list-1",
      status: "all",
      priority: "all",
      category: "all",
      search: "keyboard",
      sortBy: "newest",
    });
    expect(list1Only.map((i) => i._id)).toEqual(["item-1"]);

    const unassigned = filterAndSortWishlistItems(sampleItems, {
      listId: "unassigned",
      status: "all",
      priority: "all",
      category: "all",
      search: "",
      sortBy: "newest",
    });
    expect(unassigned.map((i) => i._id)).toEqual(["item-4"]);
  });

  it("aggregates active totals by currency, deal targets, and purchased totals", () => {
    const metrics = computeWishlistMetrics(sampleItems);
    expect(metrics.activeCount).toBe(3);
    expect(metrics.wantedCount).toBe(2);
    expect(metrics.savedCount).toBe(1);
    expect(metrics.purchasedCount).toBe(1);
    expect(metrics.highPriorityCount).toBe(1);
    expect(metrics.dealTargetsCount).toBe(1);
    expect(metrics.totalsByCurrency).toEqual({ USD: 380, INR: 500 });
    expect(metrics.purchasedTotalsByCurrency).toEqual({ USD: 40 });
  });

  it("computes active and total counts per list", () => {
    const counts = computeListCounts(sampleLists, sampleItems);
    expect(counts.get("list-1")).toEqual({ active: 2, total: 2 });
    expect(counts.get("list-2")).toEqual({ active: 0, total: 1 });
  });
});
