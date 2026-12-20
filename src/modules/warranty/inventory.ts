import type { z } from "zod";
import type {
  WarrantyItemSchema,
  WarrantyItemInputSchema,
} from "@/lib/schemas";
import { getCoverageStatus } from "@/lib/warranty/coverage";
import { distance } from "@/lib/dashboard/period";

export type Payload = z.infer<typeof WarrantyItemSchema>;
export type Item = { _id: string; payload: Payload };
export type Draft = z.input<typeof WarrantyItemInputSchema>;
export type Coverage = Payload["coverages"][number];
export type Service = Payload["service_history"][number];
export const categories = {
  appliance: "Appliance",
  electronics: "Electronics",
  computer: "Computer",
  mobile: "Mobile",
  home: "Home",
  other: "Other",
};
export const serviceTypes = {
  repair: "Repair",
  inspection: "Inspection",
  routine: "Routine",
  replacement: "Replacement",
  other: "Other",
};
export const statuses = {
  active: "Covered",
  expiring: "Expiring soon",
  expired: "Expired",
  upcoming: "Upcoming",
  unknown: "Missing dates",
  sold: "Sold",
  retired: "Retired",
};
export type Status = keyof typeof statuses;
export const heading = "text-lg font-semibold tracking-tight text-zinc-50";
export const primary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-zinc-50 px-4 text-sm font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-50";
export const button =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50";
export const panel =
  "min-w-0 rounded-2xl border border-zinc-800 bg-(--surface) shadow-(--elevation)";
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
export const dateLabel = (date?: string) =>
  date ? dateFormat.format(Date.parse(date)) : "—";
export const identity = (p: Payload) =>
  [p.brand, p.model].filter(Boolean).join(" ");
export const days = (n: number) => n + " day" + (n === 1 ? "" : "s");

export function coverageLabel(c: Coverage, today: string) {
  if (c.start_date && c.start_date > today)
    return "Starts in " + days(distance(today, c.start_date));
  if (!c.end_date) return "No expiry date";
  const left = distance(today, c.end_date);
  return left < 0
    ? "Expired " + days(-left) + " ago"
    : left === 0
      ? "Expires today"
      : "Expires in " + days(left);
}

export function editable(p: Payload): Draft {
  const { warranty_key, revision, archived, linked_bills, ...draft } = p;
  void warranty_key;
  void revision;
  void archived;
  void linked_bills;
  return { ...draft, linked_bill_ids: [], removed_bill_link_ids: [] };
}

export function inventory(items: Item[], today: string) {
  const expiries: { item: Item; coverage: Coverage; remaining: number }[] = [];
  const rows = items
    .filter((i) => !i.payload.archived)
    .map((item) => {
      const p = item.payload;
      const periods = p.coverages
        .filter((c) => !c.archived)
        .map((c) => {
          const { status, daysRemaining } = getCoverageStatus(c, today);
          if (
            p.ownership_status === "owned" &&
            c.reminder_enabled !== false &&
            (status === "active" || status === "expiring")
          ) {
            expiries.push({ item, coverage: c, remaining: daysRemaining! });
          }
          return { status, c };
        });
      // For multi-part warranties, surface the first current end date. A lapsed
      // component does not cancel a still-valid period on the same product.
      const sorted = periods.sort((a, b) =>
        (a.c.end_date ?? "~").localeCompare(b.c.end_date ?? "~"),
      );
      const current = sorted.find(
        (v) => v.status === "active" || v.status === "expiring",
      );
      const next =
        current ?? sorted.find((v) => v.status === "upcoming") ?? sorted.at(-1);
      const status: Status =
        p.ownership_status !== "owned"
          ? p.ownership_status
          : (next?.status ?? "unknown");
      const search = [
        p.name,
        p.brand,
        p.model,
        p.location,
        p.serial_number,
        p.seller,
        p.order_number,
        p.category,
        ...periods.map((v) => v.c.label),
      ]
        .join(" ")
        .toLowerCase();
      return { item, status, coverage: next?.c, search };
    });
  expiries.sort((a, b) => a.remaining - b.remaining);
  const owned = rows.filter((v) => v.item.payload.ownership_status === "owned");
  return {
    rows,
    expiries,
    owned: owned.length,
    covered: owned.filter(
      (v) => v.status === "active" || v.status === "expiring",
    ).length,
    missing: owned.filter((v) => v.status === "unknown").length,
    expired: owned.filter((v) => v.status === "expired").length,
  };
}
export type Inventory = ReturnType<typeof inventory>;
