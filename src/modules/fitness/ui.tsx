"use client";

import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  X,
  type LucideIcon,
  Bike,
  Dumbbell,
  Footprints,
  Activity,
  PersonStanding,
  Waves,
  Trophy,
  StretchHorizontal,
} from "lucide-react";
import styles from "./Fitness.module.css";
import Dialog from "@/components/ui/Dialog";

export const activityIcons = {
  strength: Dumbbell,
  run: PersonStanding,
  walk: Footprints,
  cycle: Bike,
  mobility: StretchHorizontal,
  swim: Waves,
  sport: Trophy,
  other: Activity,
};

export const panel =
  "min-w-0 rounded-3xl border border-(--hairline) bg-(--surface) shadow-(--elevation) p-4 @lg:p-6";
export const input =
  "min-h-11 w-full min-w-0 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-accent";
export const button =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-(--surface) px-3 transition-colors py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50";
export const deleteButton = cn(
  button,
  "hover:border-danger/50 hover:text-danger",
);
export const primary = cn(
  styles.action,
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-[filter] @md:px-4 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50",
);

export function Field({
  label,
  ...props
}: ComponentProps<"input"> & { label: string }) {
  return (
    <label className="grid min-w-0 gap-1.5 self-start text-sm text-zinc-300">
      <span>{label}</span>
      <input {...props} className={input} />
    </label>
  );
}

export function Notes({ value }: { value?: string }) {
  return (
    <label className="grid gap-1.5 text-sm text-zinc-300">
      Notes
      <textarea
        name="notes"
        rows={2}
        maxLength={2000}
        defaultValue={value}
        className={input}
      />
    </label>
  );
}

export function FormDialog({
  title,
  icon: Icon,
  compact,
  close,
  children,
  busy,
  error,
}: {
  title: string;
  icon: LucideIcon;
  compact?: boolean;
  close: () => void;
  children: ReactNode;
  busy: boolean;
  error: string | null;
}) {
  return (
    <Dialog
      isOpen
      onClose={() => {
        if (!busy) close();
      }}
      aria-label={title}
      className={cn("flex max-h-[85dvh] flex-col", !compact && "max-w-3xl")}
    >
      <div
        className={cn(
          styles.trend,
          "relative flex shrink-0 items-center gap-3 px-4 py-4 sm:px-6",
        )}
      >
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-(--ink-chart)/15 text-(--ink-chart)">
          <Icon size={23} />
        </span>
        <h2 className="grow text-lg font-semibold tracking-tight">{title}</h2>
        <button
          type="button"
          className="grid size-11 shrink-0 place-items-center rounded-full bg-current/10 hover:bg-current/20"
          aria-label={`Close ${title}`}
          onClick={close}
          disabled={busy}
        >
          <X size={18} />
        </button>
      </div>
      <div className="min-h-0 overflow-y-auto scroll-pb-24 px-4 pt-4 sm:px-6 sm:pt-6">
        {error && (
          <p
            role="alert"
            className="mb-4 rounded-lg bg-danger/10 p-3 text-sm text-danger"
          >
            {error}
          </p>
        )}
        {children}
      </div>
    </Dialog>
  );
}

export function FormActions({
  close,
  busy,
}: {
  close: () => void;
  busy: boolean;
}) {
  return (
    <div className="sticky bottom-0 flex justify-end gap-2 border-t border-zinc-800 bg-zinc-950 py-3">
      <button type="button" onClick={close} className={button} disabled={busy}>
        Cancel
      </button>
      <button type="submit" className={primary} disabled={busy}>
        {busy ? "Saving…" : "Save"}
      </button>
    </div>
  );
}

export function readText(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === "string" ? value.trim() || undefined : undefined;
}

export function readNumber(data: FormData, key: string) {
  const value = readText(data, key);
  return value === undefined ? undefined : Number(value);
}
