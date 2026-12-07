"use client";

import type { ComponentProps, ReactNode } from "react";
import { X } from "lucide-react";
import Dialog from "@/components/ui/Dialog";

export const panel =
  "min-w-0 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 sm:p-5";
export const input =
  "min-h-11 w-full min-w-0 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-accent";
export const button =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-zinc-800 px-3 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50";
export const primary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-zinc-950 hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50";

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
  close,
  children,
  busy,
  error,
}: {
  title: string;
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
      className="flex max-h-[85dvh] max-w-3xl flex-col"
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-800 px-4 py-2 sm:px-6">
        <h2 className="text-xl font-semibold text-zinc-100">{title}</h2>
        <button
          type="button"
          className={button}
          aria-label={`Close ${title}`}
          onClick={close}
          disabled={busy}
        >
          <X size={18} />
        </button>
      </div>
      <div className="min-h-0 overflow-y-auto p-4 sm:p-6">
        {error && (
          <p
            role="alert"
            className="mb-4 rounded-lg bg-danger-muted p-3 text-sm text-danger"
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
    <div className="flex justify-end gap-2 border-t border-zinc-800 pt-4">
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
