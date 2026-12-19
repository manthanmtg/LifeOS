import { describe, expect, it } from "vitest";
import { getQueue, initialFilters, recommend } from "../queue";
import { suggestLink, webLink } from "../utils";
import type { ReadingItem } from "../types";

const article: ReadingItem = {
  _id: "1",
  created_at: "2025-01-01",
  payload: {
    title: "Queues",
    url: "https://example.com/queues",
    priority: "high",
    type: "article",
    is_read: false,
  },
};
const course: ReadingItem = {
  _id: "2",
  created_at: "2026-01-01",
  payload: {
    ...article.payload,
    title: "Brokers",
    priority: "medium",
    type: "course",
    tags: ["tech"],
    notes: "compare tools",
  },
};
const read = {
  ...course,
  _id: "3",
  payload: { ...course.payload, is_read: true },
};

describe("Reading queue", () => {
  it("counts and recommends from the same filtered queue", () => {
    const { rows, counts } = getQueue([article, course, read], {
      ...initialFilters,
      type: "course",
      tag: "tech",
      query: "COMPARE",
      priority: "medium",
    });
    expect(counts).toEqual({ all: 2, read: 1, unread: 1 });
    expect(recommend(rows, [], null).next).toBe(course);
    expect(recommend(rows, ["2"], null).next).toBeUndefined();
    expect(recommend(rows, ["2"], null).ordered).toEqual([course]);
  });
  it("cycles suggestions without duplicating rows or suggesting a read link", () => {
    const { rows } = getQueue([course, article], initialFilters);
    expect(rows).toEqual([article, course]);
    const first = recommend(rows, [], null);
    expect(first.next).toBe(article);
    expect(recommend(rows, [], first.alternate!._id).ordered).toEqual([
      course,
      article,
    ]);
    expect(recommend([read], [], null).next).toBeUndefined();
  });
  it("honors explicit sort order and leaves the input unchanged", () => {
    const items = [article, course];
    for (const sort of ["newest", "title"] as const)
      expect(getQueue(items, { ...initialFilters, sort }).rows).toEqual([
        course,
        article,
      ]);
    expect(getQueue(items, { ...initialFilters, sort: "oldest" }).rows).toEqual(
      [article, course],
    );
    expect(items).toEqual([article, course]);
  });
  it("uses local metadata with a safe fallback for malformed paths and custom types", () => {
    expect(
      suggestLink(
        "https://www.example.com/papers/a-good-read.pdf?source=x",
        ["paper"],
        "article",
      ),
    ).toEqual({ title: "A good read", type: "paper" });
    expect(suggestLink("https://youtu.be/123", ["course"], "course")).toEqual({
      title: "youtu.be",
      type: "course",
    });
    expect(suggestLink("https://example.org/%ff", [], "article").title).toBe(
      "example.org",
    );
    expect(webLink("javascript:void(0)")).toBeUndefined();
  });
});
