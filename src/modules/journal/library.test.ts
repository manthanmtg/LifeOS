import { expect, it } from "vitest";
import {
  clearFilters,
  filterEntries,
  localDate,
  newEntry,
  parseTags,
  prompts,
} from "./library";
import { JournalSchema } from "./model";

it("keeps local calendar dates, accepts leap days and rejects invalid entries", () => {
  const date = localDate(new Date(2024, 1, 29, 0, 1));
  expect(date).toBe("2024-02-29");
  const p = { ...newEntry(date, prompts[1]), body: "A long walk" };
  expect(JournalSchema.parse(p).kind).toBe("Memory");
  for (const change of [
    { date: "2023-02-29" },
    { body: "  " },
    { photo: "https://example.org/x" },
    { tags: Array(13).fill("tag") },
    { is_public: true },
  ])
    expect(JournalSchema.safeParse({ ...p, ...change }).success).toBe(false);
});
it("normalizes tags and combines text, day, type, mood, photo and star filters", () => {
  const tags = parseTags(" home, #Travel, , travel, HOME");
  expect(tags).toEqual(["home", "travel"]);
  const payload = {
    ...newEntry("2026-03-01"),
    body: "A spring walk",
    place: "Pune",
    tags,
    starred: true,
    mood: "Good" as const,
  };
  const row = { _id: "1", created_at: "", payload, hasPhoto: true };
  const filters = {
    ...clearFilters,
    search: "PUNE spring #travel",
    day: payload.date,
    kind: payload.kind,
    tag: "travel",
    mood: "Good",
    starred: true,
    photos: true,
  };
  expect(filterEntries([row, { ...row, hasPhoto: false }], filters)).toEqual([
    row,
  ]);
  for (const change of [
    { starred: false },
    { mood: null },
    { date: "2026-02-28" },
    { kind: "Dream" as const },
    { tags: [] },
    { body: "Other" },
  ])
    expect(
      filterEntries([{ ...row, payload: { ...payload, ...change } }], filters),
    ).toEqual([]);
});
