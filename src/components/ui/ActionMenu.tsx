"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export default function ActionMenu({
  label,
  icon: Icon,
  active,
  showLabel,
  panelClassName,
  children,
}: {
  label: string;
  icon: LucideIcon;
  active?: boolean;
  showLabel?: boolean;
  panelClassName?: string;
  children: ReactNode;
}) {
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const [above, setAbove] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target))
        setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  return (
    <div
      ref={root}
      className={cn("relative shrink-0", open ? "z-30" : "z-10")}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={label}
        title={label}
        onClick={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect();
          setAbove(
            window.innerHeight - bounds.bottom < 250 && bounds.top > 250,
          );
          setOpen(!open);
        }}
        className={cn(
          "transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
          showLabel
            ? "inline-flex min-h-11 items-center gap-2 rounded-xl bg-zinc-50 px-4 text-sm font-semibold text-zinc-950 hover:bg-zinc-200"
            : "grid size-11 place-items-center rounded-xl hover:bg-zinc-800",
          !showLabel && (active ? "bg-accent/15 text-accent" : "text-zinc-400"),
        )}
      >
        <Icon className="size-5" />
        {showLabel && label}
      </button>
      {open && (
        <div
          id={menuId}
          role="group"
          aria-label={label}
          className={cn(
            "absolute right-0 z-40 max-h-[60dvh] w-52 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-900 p-1.5 shadow-lg",
            above ? "bottom-full mb-1" : "top-full mt-1",
            panelClassName,
          )}
          onClick={(event) => {
            if (
              event.target instanceof Element &&
              event.target.closest("button, a")
            ) {
              setOpen(false);
              trigger.current?.focus();
            }
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}
