"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, X } from "lucide-react";
import { useDialogAccessibility } from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";

// Mounted only while open. Escape, focus and scroll locking follow the shared dialog stack.
export default function BingeSheet({
  title,
  children,
  onClose,
  drawer = false,
  busy = false,
  initialFocusRef,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  drawer?: boolean;
  busy?: boolean;
  initialFocusRef?: RefObject<HTMLElement | null>;
}) {
  const backdropRef = useRef<HTMLDivElement>(null);
  const dialogRef = useDialogAccessibility({
    isOpen: true,
    onClose: () => {
      if (!busy) onClose();
    },
    initialFocusRef,
  });
  // Mobile keyboards resize the visual viewport independently of 100dvh.
  useEffect(() => {
    const viewport = window.visualViewport;
    const backdrop = backdropRef.current;
    if (!viewport || !backdrop) return;
    const fitViewport = () => {
      backdrop.style.height = Math.round(viewport.height) + "px";
      backdrop.style.top = Math.round(viewport.offsetTop) + "px";
    };
    fitViewport();
    viewport.addEventListener("resize", fitViewport);
    viewport.addEventListener("scroll", fitViewport);
    return () => {
      viewport.removeEventListener("resize", fitViewport);
      viewport.removeEventListener("scroll", fitViewport);
    };
  }, []);
  return createPortal(
    <div
      ref={backdropRef}
      className={cn(
        "fixed inset-0 z-[110] flex bg-zinc-950/70 backdrop-blur-sm",
        drawer
          ? "justify-end"
          : "items-end justify-center sm:items-center sm:p-4",
      )}
      onClick={(event) => {
        if (!busy && event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={dialogRef}
        tabIndex={-1}
        className={cn(
          "flex w-full flex-col overflow-hidden bg-zinc-900 text-zinc-50 shadow-2xl outline-none [overflow-wrap:anywhere] pt-[env(safe-area-inset-top)]",
          drawer
            ? "h-full sm:max-w-[560px] sm:border-l sm:border-zinc-800"
            : "max-h-[94%] max-w-lg rounded-t-2xl sm:rounded-2xl border border-zinc-800",
        )}
      >
        <header className="flex shrink-0 items-center gap-2 border-b border-zinc-800 px-3 py-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label={`Close ${title}`}
            className={cn(
              "grid size-11 shrink-0 place-items-center rounded-lg text-zinc-300 hover:bg-zinc-800",
              !drawer && "order-last",
            )}
          >
            {drawer ? (
              <ArrowLeft className="size-5" />
            ) : (
              <X className="size-5" />
            )}
          </button>
          <h2 className="line-clamp-2 flex-1 px-1 text-lg font-semibold tracking-tight">
            {title}
          </h2>
        </header>
        {drawer ? (
          children
        ) : (
          <div className="min-h-0 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
            {children}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
