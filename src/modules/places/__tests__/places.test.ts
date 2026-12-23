import { describe, it, expect } from "vitest";
import {
  inView,
  mapLink,
  matches,
  order,
  PlaceSchema,
  type Place,
} from "../model";

describe("Places", () => {
  const base = {
    name: "Sun & Sand",
    category: "cafes",
    city: "Panaji",
    tags: ["Brunch", "Work"],
  };
  const visited = {
    visits: [
      { date: "2026-04-30", note: "Quiet terrace" },
      { date: "2026-03-02", note: "" },
    ],
    favourite: true,
  };
  const entry = (payload: Partial<Place>, date = "2026-06-02") => ({
    _id: date,
    created_at: date,
    version: "v",
    payload: PlaceSchema.parse({ ...base, ...payload }),
  });
  it("keeps the wishlist separate from visited favourites", () => {
    const saved = entry({}).payload;
    const favourite = entry(visited).payload;
    expect(inView(saved, "explore")).toBe(true);
    expect(inView(saved, "visited")).toBe(false);
    expect(inView(favourite, "visited")).toBe(true);
    expect(inView(favourite, "favourites")).toBe(true);
    expect(inView(favourite, "explore")).toBe(false);
    expect(
      inView(entry({ visits: [{ date: "", note: "" }] }).payload, "visited"),
    ).toBe(true);
  });
  it.each([
    { name: " " },
    { category: "unknown" },
    { favourite: true },
    { rating: 4 },
    { ...visited, priority: true },
    { ...visited, rating: 6 },
    { visits: [{ date: "2026-02-29", note: "" }] },
    { mapUrl: "javascript:alert(1)" },
  ])("rejects inconsistent data %j", (input) => {
    expect(PlaceSchema.safeParse({ ...base, ...input }).success).toBe(false);
  });
  it("combines case-insensitive city and tag filters with category and visit notes", () => {
    const p = entry(visited).payload;
    expect(matches(p, "cafe terrace sand", "panaji", "brunch")).toBe(true);
    expect(matches(p, "sand", "Pune", "work")).toBe(false);
    expect(matches(p, "sand", "", "lunch")).toBe(false);
  });
  it("encodes fallback map searches and preserves an explicit link", () => {
    expect(new URL(mapLink(entry({}).payload)).searchParams.get("query")).toBe(
      "Sun & Sand, Panaji",
    );
    const mapUrl = "https://maps.app.goo.gl/abc";
    expect(mapLink(entry({ mapUrl }).payload)).toBe(mapUrl);
  });
  it("sorts by priority or latest actual visit regardless of input order", () => {
    const pinned = entry({ priority: true }, "2025-01-01");
    expect([entry({}), pinned].sort(order("explore", "default"))[0]).toBe(
      pinned,
    );
    const recent = entry(visited, "2025-01-01");
    const older = entry({ visits: [{ date: "2026-03-18", note: "" }] });
    expect([older, recent].sort(order("visited", "default"))[0]).toBe(recent);
  });
});
