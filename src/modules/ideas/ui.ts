import { cn } from "@/lib/utils";
export const panel =
  "rounded-2xl border border-zinc-800 bg-(--surface) shadow-(--elevation)";
export const button =
  "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium text-zinc-200 hover:bg-zinc-800/60 disabled:opacity-50";
export const primary = cn(button, "bg-zinc-50 text-zinc-950 hover:bg-zinc-200");
export const field =
  "min-h-11 w-full min-w-0 rounded-xl border border-zinc-700 bg-(--surface) px-3 text-base text-zinc-50 placeholder:text-zinc-400 focus:border-accent sm:text-sm";
export const label =
  "grid min-w-0 content-start gap-1.5 text-sm font-medium text-zinc-200";
export const pair = "grid gap-3 min-[440px]:grid-cols-2";
export const colors = {
  raw: "var(--series-third)",
  exploring: "var(--series-primary)",
  archived: "var(--color-zinc-400)",
};
export type View = "board" | "list" | "review";
