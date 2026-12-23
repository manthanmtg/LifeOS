import type { ComponentProps } from "react";
import {
  BriefcaseBusiness,
  ChevronDown,
  Car,
  HeartPulse,
  Home,
  Plane,
  ShieldCheck,
  Umbrella,
  UsersRound,
} from "lucide-react";
import { distance } from "@/lib/dashboard/period";
import { cn } from "@/lib/utils";
import type { Category, Item } from "@/lib/insurance/model";

export const button =
  "inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50";
export const primary =
  button + " bg-accent text-zinc-950 hover:bg-accent-hover";
export const secondary =
  button + " bg-zinc-900 border border-zinc-800 hover:border-accent";
export const field =
  "min-h-11 min-w-0 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-base font-normal text-zinc-50 sm:pointer-fine:text-sm";
// Native WebKit menu controls can ignore min-height. Keep the system picker
// and keyboard semantics while giving its trigger the same hit area as inputs.
export function PolicySelect({
  className = field,
  ...props
}: ComponentProps<"select">) {
  return (
    <span className="relative block min-w-0">
      <select
        {...props}
        className={cn(
          className,
          "block h-11 appearance-none pr-8 disabled:opacity-70",
        )}
      />
      <ChevronDown
        size={16}
        aria-hidden="true"
        className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2"
      />
    </span>
  );
}
export const kinds = {
  Life: [UsersRound, "bg-accent/12 text-accent", "Family & term plans"],
  Health: [HeartPulse, "bg-success/12 text-success", "Medical expenses"],
  Motor: [Car, "bg-warning/12 text-warning", "Cars & two-wheelers"],
  Home: [Home, "bg-accent/12 text-accent", "Property & contents"],
  Travel: [Plane, "bg-success/12 text-success", "Trips abroad or at home"],
  Accident: [ShieldCheck, "bg-warning/12 text-warning", "Injury & disability"],
  Business: [
    BriefcaseBusiness,
    "bg-accent/12 text-accent",
    "Assets & liability",
  ],
  Other: [Umbrella, "bg-zinc-800 text-zinc-200", "Any other policy"],
} as const;
export function TypeIcon({ category }: { category: Category }) {
  const [Icon, color] = kinds[category];
  return (
    <span
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-2xl",
        color,
      )}
    >
      <Icon size={22} aria-hidden />
    </span>
  );
}
export function money(n: number, currency: string) {
  return n.toLocaleString(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}
export function dateLabel(d: string) {
  return d
    ? new Date(d).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : "—";
}
export function relative(d: string, today: string) {
  const days = distance(today, d);
  if (days < 0) return -days + "d overdue";
  return days === 0
    ? "Today"
    : days === 1
      ? "Tomorrow"
      : days <= 365
        ? "In " + days + " days"
        : dateLabel(d);
}
export type Panel =
  | { view: "new"; category: Category }
  | {
      view: "documents" | "details" | "edit" | "payment" | "claim" | "delete";
      item: Item;
      documentId?: string;
      index?: number;
    };
export type Open = (panel: Panel) => void;
