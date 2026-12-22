import { describe, expect, it } from "vitest";
import { contentAction } from "../content-action";

describe("contentAction", () => {
  it.each([
    ["create", "income", "create_income"],
    ["update", "income", "edit_income"],
    ["create", "expense", "create_expense"],
    ["update", "expense", "edit_expense"],
  ] as const)("classifies %s of an %s", (verb, type, expected) => {
    expect(contentAction("expense", verb, { type })).toBe(expected);
  });

  it("falls back to the verb for malformed or unrelated payloads", () => {
    expect(contentAction("expense", "create", null)).toBe("create");
    expect(contentAction("expense", "update", [])).toBe("update");
    expect(contentAction("expense", "update", { type: "other" })).toBe(
      "update",
    );
    expect(contentAction("other", "create", { type: "income" })).toBe("create");
  });

  it("prioritizes a status transition over a checklist toggle", () => {
    expect(
      contentAction(
        "compass_task",
        "update",
        { status: "done", checklist: [{ id: "a", completed: true }] },
        { status: "todo", checklist: [{ id: "a", completed: false }] },
      ),
    ).toBe("update_status");
  });

  it("detects a completion change for an existing checklist item", () => {
    expect(
      contentAction(
        "compass_task",
        "update",
        { status: "todo", checklist: [{ id: "a", completed: true }] },
        { status: "todo", checklist: [{ id: "a", completed: false }] },
      ),
    ).toBe("toggle_checklist");
  });

  it("does not classify added or malformed checklist items as toggles", () => {
    expect(
      contentAction(
        "compass_task",
        "update",
        { checklist: [null, { id: "new", completed: true }] },
        { checklist: [null, { id: "old", completed: false }] },
      ),
    ).toBe("update");
  });

  it("falls back when the previous task or checklist is unavailable", () => {
    expect(contentAction("compass_task", "create", { status: "todo" })).toBe(
      "create",
    );
    expect(contentAction("compass_task", "update", { checklist: [] }, {})).toBe(
      "update",
    );
  });
});
