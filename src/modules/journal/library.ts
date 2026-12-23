import type { Entry, Preview } from "./model";

export const prompts = [
  { kind: "Daily", text: "What was the best part of your day?" },
  { kind: "Memory", text: "Which little moment do you want to remember?" },
  { kind: "Reflection", text: "What’s been on your mind lately?" },
  { kind: "Gratitude", text: "Who made your day a little easier?" },
  { kind: "Win", text: "What did you do that took courage?" },
  { kind: "Dream", text: "What did you dream about last night?" },
  { kind: "Daily", text: "What took you by surprise today?" },
  { kind: "Memory", text: "What sound or smell brings you back home?" },
  {
    kind: "Reflection",
    text: "What would you like to do differently tomorrow?",
  },
  {
    kind: "Gratitude",
    text: "What ordinary thing would you miss if it disappeared?",
  },
  { kind: "Win", text: "What feels easier now than it did a month ago?" },
  { kind: "Dream", text: "If you had a free year, where would you start?" },
] as const;

export const pad = (n: number) => String(n).padStart(2, "0");
export function localDate(d: Date) {
  return `${String(d.getFullYear()).padStart(4, "0")}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export const displayDate = (
  date: string,
  options: Intl.DateTimeFormatOptions = { dateStyle: "long" },
) => new Date(date + "T12:00:00").toLocaleDateString("en-US", options);
export function newEntry(
  date: string,
  prompt?: (typeof prompts)[number],
): Entry {
  return {
    date,
    kind: prompt?.kind ?? "Daily",
    title: prompt?.text ?? "",
    body: "",
    mood: null,
    place: "",
    tags: [],
    starred: false,
    photo: null,
  };
}
export function parseTags(text: string) {
  return [
    ...new Set(
      text
        .split(",")
        .map((t) => t.trim().replace(/^#+/, "").trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
}
export const clearFilters = {
  search: "",
  day: "",
  kind: "",
  mood: "",
  tag: "",
  starred: false,
  photos: false,
};
export type Filters = typeof clearFilters;
export function filterEntries(rows: Preview[], f: Filters) {
  const words = f.search.toLowerCase().trim().split(/\s+/);
  return rows.filter(({ payload: p, hasPhoto }) => {
    if (
      (f.day && p.date !== f.day) ||
      (f.kind && p.kind !== f.kind) ||
      (f.mood && p.mood !== f.mood) ||
      (f.tag && !p.tags.includes(f.tag)) ||
      (f.starred && !p.starred) ||
      (f.photos && !hasPhoto)
    )
      return false;
    if (!words[0]) return true;
    const text = [
      p.title,
      p.body,
      p.place,
      p.kind,
      p.mood,
      p.date,
      ...p.tags.map((t) => "#" + t),
    ]
      .join(" ")
      .toLowerCase();
    return words.every((w) => text.includes(w));
  });
}
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch("/api/content" + path, {
    cache: "no-store",
    ...init,
  });
  if (response.status === 409)
    throw new Error(
      "This entry changed elsewhere. Copy any edits, then reopen the entry to see the latest version.",
    );
  if (response.status === 401)
    throw new Error(
      "Your session expired. Sign in again to access your journal.",
    );
  if (response.status === 404)
    throw new Error(
      "This entry no longer exists. Refresh the journal to update your list.",
    );
  if (!response.ok)
    throw new Error("Couldn’t reach your journal. Please try again.");
  return (await response.json()).data;
}
