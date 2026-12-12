import { describe, expect, it } from "vitest";
import { getModuleSearchResults, highlightText } from "@/lib/module-search";
import type { AdminModuleItem } from "@/lib/admin-modules";

const modules: AdminModuleItem[] = [
  {
    key: "expenses",
    href: "/admin/expenses",
    name: "Expenses",
    description: "Track spending, categories, and day-to-day costs.",
    tags: ["money", "finance", "budget"],
    icon: "DollarSign",
  },
  {
    key: "todo",
    href: "/admin/todo",
    name: "Todo",
    description: "Task capture, prioritization, and completion flow.",
    tags: ["tasks", "checklist", "productivity"],
    icon: "CheckSquare",
  },
  {
    key: "ai-usage",
    href: "/admin/ai-usage",
    name: "AI Usage",
    description: "Track provider costs and token limits.",
    tags: ["ai", "providers", "budget"],
    icon: "Bot",
  },
];

describe("module-search", () => {
  it("returns no entries when there are no modules", () => {
    expect(getModuleSearchResults([], "expenses")).toEqual([]);
  });

  it("returns every module in registry order for a blank query", () => {
    const results = getModuleSearchResults(modules, "   ");

    expect(results.map((result) => result.item.key)).toEqual([
      "expenses",
      "todo",
      "ai-usage",
    ]);
    expect(results.map((result) => result.score)).toEqual([3, 2, 1]);
  });

  it("scores direct name matches ahead of tag matches", () => {
    const results = getModuleSearchResults(modules, "exp");

    expect(results[0]?.item.key).toBe("expenses");
  });

  it("ranks the exact dashboard alias ahead of incidental task matches", () => {
    const maintenance: AdminModuleItem = {
      key: "maintenance",
      href: "/admin/maintenance",
      name: "Maintenance",
      description: "Repair tasks and service reminders.",
      tags: ["tasks"],
      icon: "Wrench",
    };

    expect(
      getModuleSearchResults([maintenance, ...modules], "  TASKS  ")
        .map((result) => result.item.key)
        .slice(0, 2),
    ).toEqual(["todo", "maintenance"]);
  });

  it("matches across tags and descriptions", () => {
    const financeResults = getModuleSearchResults(modules, "finance");
    const taskResults = getModuleSearchResults(modules, "prior");

    expect(financeResults[0]?.item.key).toBe("expenses");
    expect(taskResults[0]?.item.key).toBe("todo");
  });

  it("matches hyphenated module slugs as searchable words", () => {
    const results = getModuleSearchResults(modules, "usage");

    expect(results[0]?.item.key).toBe("ai-usage");
  });

  it("requires every query token to match the same module", () => {
    const results = getModuleSearchResults(modules, "budget provider");

    expect(results).toHaveLength(1);
    expect(results[0]?.item.key).toBe("ai-usage");
  });

  it("normalizes case and whitespace in query tokens", () => {
    const results = getModuleSearchResults(modules, "   TODO   ");

    expect(results[0]?.item.key).toBe("todo");
    expect(results.length).toBeGreaterThan(0);
  });

  it("keeps modules with repeated query tokens when they match", () => {
    const results = getModuleSearchResults(modules, "exp exp");

    expect(results).toHaveLength(1);
    expect(results[0]?.item.key).toBe("expenses");
    expect(results[0]?.score).toBeGreaterThan(0);
  });

  it("supports non-adjacent punctuation-like spacing in query tokens", () => {
    const results = getModuleSearchResults(modules, "  ai   usage ");

    expect(results).toHaveLength(1);
    expect(results[0]?.item.key).toBe("ai-usage");
  });

  it("supports subsequence matches without marking substring highlights", () => {
    const results = getModuleSearchResults(modules, "tsk");

    expect(results[0]?.item.key).toBe("todo");
    expect(results[0]?.matchedTags).toEqual([{ tag: "tasks", matches: [] }]);
  });

  it("returns no results when every token cannot be matched", () => {
    expect(getModuleSearchResults(modules, "ghost query")).toHaveLength(0);
  });

  it("splits highlighted text into stable parts", () => {
    expect(highlightText("Expenses", [{ start: 0, end: 3 }])).toEqual([
      { text: "Exp", highlighted: true },
      { text: "enses", highlighted: false },
    ]);
  });

  it("omits empty highlight fragments around adjacent ranges", () => {
    expect(
      highlightText("Budget", [
        { start: 0, end: 3 },
        { start: 3, end: 6 },
      ]),
    ).toEqual([
      { text: "Bud", highlighted: true },
      { text: "get", highlighted: true },
    ]);
  });

  it("highlights substring with matching token in the middle", () => {
    expect(highlightText("Budget", [{ start: 1, end: 3 }])).toEqual([
      { text: "B", highlighted: false },
      { text: "ud", highlighted: true },
      { text: "get", highlighted: false },
    ]);
  });

  it("keeps overlapping ranges fully highlighted without gaps", () => {
    expect(
      highlightText("Budget", [
        { start: 0, end: 4 },
        { start: 2, end: 6 },
      ]),
    ).toEqual([
      { text: "Budg", highlighted: true },
      { text: "dget", highlighted: true },
    ]);
  });
});
