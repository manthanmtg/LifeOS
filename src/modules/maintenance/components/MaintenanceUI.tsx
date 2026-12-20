"use client";

import { useRef, type ReactNode, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { X, Wrench } from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";

export const panel =
  "min-w-0 rounded-2xl border border-zinc-800 bg-(--surface) shadow-(--elevation)";
export const button =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium text-zinc-200 hover:bg-zinc-800/60 disabled:opacity-50";
export const iconButton = cn(button, "size-11 shrink-0 p-0");
export const primary = cn(
  button,
  "bg-zinc-50 text-zinc-950 hover:bg-zinc-200 px-4 font-semibold",
);
export const field =
  "min-h-11 min-w-0 w-full rounded-xl border border-zinc-700 bg-(--surface) px-3 text-base text-zinc-50 focus:border-accent focus:ring-2 focus:ring-accent/20 sm:text-sm [html:not(.light)_&]:scheme-dark";
export const label =
  "grid min-w-0 content-start gap-1.5 text-sm font-medium text-zinc-200";
export const pair = "grid grid-cols-1 gap-3 min-[375px]:grid-cols-2";

export function Modal({
  title,
  children,
  footer,
  submit,
  busy,
  close,
  error,
}: {
  title: string;
  children: ReactNode;
  footer: ReactNode;
  submit?: (event: FormEvent<HTMLFormElement>) => void;
  busy: boolean;
  close: () => void;
  error: string;
}) {
  const dismiss = useRef<HTMLButtonElement>(null);
  return createPortal(
    <Dialog
      isOpen
      aria-labelledby="maintenance-heading"
      initialFocusRef={dismiss}
      onClose={() => {
        if (!busy) close();
      }}
      closeOnBackdrop={false}
      className="max-w-xl rounded-2xl bg-(--surface) text-zinc-50"
      backdropClassName="bg-(--ink-panel)/50"
    >
      <form
        onSubmit={submit ?? ((e) => e.preventDefault())}
        className="flex max-h-[calc(100dvh-3rem)] flex-col"
      >
        <header className="flex shrink-0 items-center gap-3 bg-(--ink-panel) px-4 py-3 text-(--ink-text) sm:px-6">
          <Wrench className="size-5 shrink-0 text-(--ink-chart)" />
          <h2
            id="maintenance-heading"
            className="min-w-0 flex-1 truncate text-lg font-semibold"
          >
            {title}
          </h2>
          <button
            type="button"
            ref={dismiss}
            disabled={busy}
            onClick={close}
            className="grid size-11 place-items-center rounded-xl hover:bg-(--ink-text)/10"
            aria-label="Close dialog"
          >
            <X className="size-5" />
          </button>
        </header>
        <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {children}
        </div>
        <footer className="shrink-0 border-t border-zinc-800 px-4 py-3 sm:px-6">
          {error && (
            <p
              role="alert"
              className="mb-2 rounded-lg bg-danger/10 p-2 text-sm"
            >
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            {footer}
          </div>
        </footer>
      </form>
    </Dialog>,
    document.body,
  );
}
