function fields(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

// Classify locally before scheduling. Only the fixed action name leaves the handler.
// A coalesced Compass save produces one event, with a status transition taking priority.
export function contentAction(
  type: string,
  verb: "create" | "update",
  next: unknown,
  previous?: unknown,
) {
  if (!fields(next)) return verb;
  if (type === "expense") {
    if (next.type === "income")
      return verb === "create" ? "create_income" : "edit_income";
    if (next.type === "expense")
      return verb === "create" ? "create_expense" : "edit_expense";
  }
  if (type !== "compass_task" || !fields(previous)) return verb;
  if (next.status !== previous.status) return "update_status";
  if (Array.isArray(previous.checklist) && Array.isArray(next.checklist)) {
    const completed = new Map(
      previous.checklist
        .filter(fields)
        .map((item) => [item.id, item.completed]),
    );
    if (
      next.checklist.some(
        (item) =>
          fields(item) &&
          completed.has(item.id) &&
          completed.get(item.id) !== item.completed,
      )
    )
      return "toggle_checklist";
  }
  return verb;
}
