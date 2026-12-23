import { moduleRegistry } from "@/registry";
import type { View, DashboardSettings } from "@/lib/dashboard/settings";

export const panels: Record<string, string> = {
  attention: "Needs attention",
  spending: "Spending",
  agenda: "Coming up",
  recent: "Continue",
  review: "Activity review",
};
export const label = (key: string) =>
  panels[key] || moduleRegistry[key]?.name || key;
export function view(name: string, items: string[]): View {
  return { name, items, mobile: [], sizes: {}, headings: {} };
}
export function defaults(modules: string[]): DashboardSettings {
  return {
    name: "",
    views: [
      view("Today", [
        "attention",
        "spending",
        "agenda",
        "recent",
        "review",
        "habits",
        "fitness",
        "shopping-list",
      ]),
      view("Overview", modules),
      view("Money", [
        "spending",
        "agenda",
        "recurring-expenses",
        "emi-tracker",
        "lending",
        "insurance",
        "expense-spaces",
        "bills",
        "wishlist",
      ]),
      view("Wellness", [
        "review",
        "agenda",
        "journal",
        "health",
        "fitness",
        "habits",
        "people",
      ]),
      view("Productivity", [
        "attention",
        "recent",
        "compass",
        "notes",
        "ideas",
        "todo",
        "calendar",
        "reminders",
        "reading",
        "bookshelf",
        "whiteboard",
        "slides",
        "blog",
      ]),
      view("Insights", [
        "review",
        "spending",
        "analytics",
        "rain-tracker",
        "crop-history",
        "ai-usage",
      ]),
    ],
  };
}
export function ordered(v: View, mobile: boolean) {
  return mobile && v.mobile.length
    ? [...new Set([...v.mobile.filter((k) => v.items.includes(k)), ...v.items])]
    : v.items;
}
export function size(v: View, k: string) {
  return (
    v.sizes[k] ?? (k === "review" ? "wide" : panels[k] ? "medium" : "small")
  );
}
export const spans = {
  small: "md:col-span-6 xl:col-span-4",
  medium: "md:col-span-6",
  large: "md:col-span-12 xl:col-span-8",
  wide: "md:col-span-12",
};
