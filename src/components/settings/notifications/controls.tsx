"use client";
import { cn } from "@/lib/utils";

export const card =
  "min-w-0 rounded-2xl bg-zinc-900 border border-zinc-800 shadow-sm";
export const btn =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-zinc-700 px-3 py-2 text-sm font-medium text-zinc-200 transition-colors hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed";
export const primary = cn(
  btn,
  "bg-accent border-transparent text-zinc-950 hover:bg-accent-hover",
);
export const field =
  "mt-1.5 block min-h-11 w-full min-w-0 rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-base text-zinc-100 focus:border-accent sm:text-sm";
export const muted = "text-sm text-zinc-400";
export const heading = "text-base font-semibold tracking-tight text-zinc-50";
export const linkBtn =
  "inline-flex min-h-11 items-center justify-center gap-1.5 text-sm font-medium text-zinc-200 hover:text-accent disabled:opacity-50";
export type Mutate = (
  path: string,
  method: string,
  body: unknown,
  success: string,
) => Promise<boolean>;

export function Toggle({
  label,
  on,
  change,
  disabled,
}: {
  label: string;
  on: boolean;
  change: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={on}
      disabled={disabled}
      onClick={change}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg disabled:opacity-50"
    >
      <span
        className={cn(
          "flex h-6 w-10 items-center rounded-full p-1 transition-colors",
          on ? "bg-accent" : "bg-zinc-600",
        )}
      >
        <span
          className={cn(
            "size-4 rounded-full bg-zinc-950 shadow-sm motion-safe:transition-transform",
            on && "translate-x-4",
          )}
        />
      </span>
    </button>
  );
}

export function timestamp(value?: string) {
  if (!value || !Number.isFinite(Date.parse(value))) return "";
  return new Date(value).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
