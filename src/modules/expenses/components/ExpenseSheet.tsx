"use client";

import { useId, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import Dialog from "@/components/ui/Dialog";

export default function ExpenseSheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = useId();

  if (typeof document === "undefined") return null;

  return createPortal(
    <Dialog
      isOpen={open}
      onClose={onClose}
      aria-labelledby={titleId}
      containerClassName="items-end p-0 [padding-top:env(safe-area-inset-top)] [padding-inline:0] [padding-bottom:0]"
      className="expenses flex max-h-[90dvh] flex-col rounded-b-none border-x-0 border-b-0 bg-[var(--surface)] [padding-left:env(safe-area-inset-left)] [padding-right:env(safe-area-inset-right)] [padding-bottom:env(safe-area-inset-bottom)]"
    >
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-zinc-800 px-4 py-2">
        <h2
          id={titleId}
          className="min-w-0 break-words font-semibold text-xl text-zinc-50"
        >
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sheet"
          className="grid size-11 shrink-0 place-items-center rounded-xl text-zinc-400 hover:bg-zinc-800 hover:text-zinc-50"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </header>
      <div className="min-h-0 overflow-y-auto overscroll-contain p-4">
        {children}
      </div>
    </Dialog>,
    document.body,
  );
}
