import { describe, expect, it } from "vitest";
import {
  buildBingeStats,
  formatRelativeDate,
  getRatingDescriptor,
  getTitleMonogram,
  pickCurrentlyWatching,
  pickNextUp,
  sortBingeItems,
} from "../components/helpers";
import type { BingeItem } from "../types";

const makeItem = (
  id: string,
  createdAt: string,
  payload: Partial<BingeItem["payload"]> = {},
): BingeItem => ({
  _id: id,
  created_at: createdAt,
  payload: {
    title: id,
    type: "movie",
    status: "to_watch",
    rewatched: false,
    rewatch_count: 0,
    ...payload,
  },
});

describe("binge helpers", () => {
  it("formats relative dates against an explicit clock value", () => {
    const nowMs = new Date("2026-05-19T12:00:00.000Z").getTime();

    expect(formatRelativeDate("2026-05-19T09:00:00.000Z", nowMs)).toBe("Today");
    expect(formatRelativeDate("2026-05-18T12:00:00.000Z", nowMs)).toBe(
      "Yesterday",
    );
    expect(formatRelativeDate("2026-05-12T12:00:00.000Z", nowMs)).toBe(
      "1w ago",
    );
  });

  it("builds monthly stats from an explicit month anchor", () => {
    const stats = buildBingeStats(
      [
        makeItem("completed-this-month", "2026-05-05T00:00:00.000Z", {
          status: "completed",
          rating: 8,
        }),
        makeItem("watching-last-month", "2026-04-10T00:00:00.000Z", {
          status: "watching",
          type: "series",
        }),
        makeItem("older-doc", "2026-01-15T00:00:00.000Z", {
          type: "documentary",
        }),
      ],
      new Date("2026-05-19T12:00:00.000Z"),
    );

    expect(stats.total).toBe(3);
    expect(stats.completed).toBe(1);
    expect(stats.watching).toBe(1);
    expect(stats.avgRating).toBe(8);
    expect(stats.series).toBe(1);
    expect(stats.docs).toBe(1);
    expect(stats.monthlyData).toEqual([0, 1, 0, 0, 1, 1]);
    expect(stats.completionData).toEqual([0, 0, 0, 0, 0, 1]);
  });

  it("picks the newest queued titles as next-up suggestions", () => {
    const suggestions = pickNextUp(
      [
        makeItem("old", "2026-01-01T00:00:00.000Z"),
        makeItem("queued-1", "2026-05-01T00:00:00.000Z"),
        makeItem("watching", "2026-05-02T00:00:00.000Z", {
          status: "watching",
        }),
        makeItem("queued-2", "2026-05-03T00:00:00.000Z"),
        makeItem("queued-3", "2026-04-15T00:00:00.000Z"),
        makeItem("queued-4", "2026-04-20T00:00:00.000Z"),
      ],
      3,
    );

    expect(suggestions.map((item) => item.payload.title)).toEqual([
      "queued-2",
      "queued-1",
      "queued-4",
    ]);
  });

  it("returns nothing when the watchlist is empty or all queued", () => {
    expect(pickNextUp([], 3)).toEqual([]);
    expect(
      pickNextUp([
        makeItem("done", "2026-05-01T00:00:00.000Z", { status: "completed" }),
      ]).map((item) => item.payload.title),
    ).toEqual([]);
  });

  it("picks currently watching titles newest first", () => {
    const watching = pickCurrentlyWatching(
      [
        makeItem("older", "2026-04-01T00:00:00.000Z", { status: "watching" }),
        makeItem("queued", "2026-05-10T00:00:00.000Z", { status: "to_watch" }),
        makeItem("newer", "2026-05-12T00:00:00.000Z", { status: "watching" }),
      ],
      6,
    );
    expect(watching.map((item) => item.payload.title)).toEqual([
      "newer",
      "older",
    ]);
  });

  it("sorts items by rating, title, year, and recent", () => {
    const items = [
      makeItem("Zeta", "2026-05-01T00:00:00.000Z", {
        rating: 7,
        year: 2020,
      }),
      makeItem("Alpha", "2026-05-03T00:00:00.000Z", {
        rating: 9,
        year: 2018,
      }),
      makeItem("Beta", "2026-05-02T00:00:00.000Z", {
        rating: 8,
        year: 2024,
      }),
    ];

    expect(
      sortBingeItems(items, "recent").map((item) => item.payload.title),
    ).toEqual(["Alpha", "Beta", "Zeta"]);
    expect(
      sortBingeItems(items, "rating").map((item) => item.payload.title),
    ).toEqual(["Alpha", "Beta", "Zeta"]);
    expect(
      sortBingeItems(items, "title").map((item) => item.payload.title),
    ).toEqual(["Alpha", "Beta", "Zeta"]);
    expect(
      sortBingeItems(items, "year").map((item) => item.payload.title),
    ).toEqual(["Beta", "Zeta", "Alpha"]);
  });

  it("computes rating descriptors and title monograms", () => {
    expect(getRatingDescriptor(10)).toBe("Masterpiece");
    expect(getRatingDescriptor(8)).toBe("Great");
    expect(getRatingDescriptor(7)).toBe("Good");
    expect(getRatingDescriptor(6)).toBe("Solid");
    expect(getRatingDescriptor(4)).toBe("Mixed");
    expect(getRatingDescriptor(2)).toBe("Weak");

    expect(getTitleMonogram("")).toBe("?");
    expect(getTitleMonogram("Andor")).toBe("AN");
    expect(getTitleMonogram("Breaking Bad")).toBe("BB");
  });
});
