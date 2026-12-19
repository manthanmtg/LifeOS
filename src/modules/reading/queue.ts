import type { ReadingItem } from "./types";
import { PRIORITY_ORDER, parseIsoDate, webLink } from "./utils";

export const sortLabels = {
  priority: "Priority first",
  newest: "Newest saved",
  oldest: "Oldest saved",
  title: "Title A–Z",
};

export const initialFilters = {
  query: "",
  status: "unread",
  type: "",
  tag: "",
  priority: "",
  sort: "priority" as keyof typeof sortLabels,
};
export type Filters = typeof initialFilters;

export function getQueue(items: ReadingItem[], filters: Filters) {
  const query = filters.query.trim().toLowerCase();
  const matches = items.filter(({ payload: p }) => {
    if (filters.type && p.type !== filters.type) return false;
    if (filters.tag && !p.tags?.includes(filters.tag)) return false;
    if (filters.priority && p.priority !== filters.priority) return false;
    return (
      !query ||
      [p.title, p.url, p.source_domain, p.type, p.notes, ...(p.tags ?? [])]
        .join(" ")
        .toLowerCase()
        .includes(query)
    );
  });
  const read = matches.filter((item) => item.payload.is_read).length;
  const counts = { read, unread: matches.length - read, all: matches.length };
  const rows = matches.filter(
    ({ payload }) =>
      filters.status === "all" ||
      payload.is_read === (filters.status === "read"),
  );
  rows.sort((a, b) => {
    if (filters.sort === "title")
      return a.payload.title.localeCompare(b.payload.title);
    if (filters.sort === "priority") {
      const priority =
        PRIORITY_ORDER[a.payload.priority] - PRIORITY_ORDER[b.payload.priority];
      if (priority) return priority;
    }
    const left = parseIsoDate(a.created_at);
    const right = parseIsoDate(b.created_at);
    if (left === null || right === null)
      return Number(left === null) - Number(right === null);
    return filters.sort === "oldest" ? left - right : right - left;
  });
  return { rows, counts };
}

// Keep every link visible. Snooze only affects the recommendation.
export function recommend(
  rows: ReadingItem[],
  snoozed: string[],
  choice: string | null,
) {
  const eligible = rows.filter(
    (item) =>
      !item.payload.is_read &&
      !snoozed.includes(item._id) &&
      webLink(item.payload.url),
  );
  const index = Math.max(
    0,
    eligible.findIndex((item) => item._id === choice),
  );
  const next = eligible[index];
  return {
    next,
    alternate:
      eligible.length > 1 ? eligible[(index + 1) % eligible.length] : undefined,
    ordered: next ? [next, ...rows.filter((item) => item !== next)] : rows,
  };
}
