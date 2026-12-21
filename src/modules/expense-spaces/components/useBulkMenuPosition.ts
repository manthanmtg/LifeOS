"use client";

import { useLayoutEffect, useRef } from "react";

export function useBulkMenuPosition(enabled: boolean) {
  const menu = useRef<HTMLDivElement>(null);
  // Keep the list inside the dialog's focus trap, above the scrolling grid.
  useLayoutEffect(() => {
    const panel = menu.current;
    if (!enabled || !panel) return;
    const anchor = panel.parentElement!;
    const position = () => {
      const rect = anchor.getBoundingClientRect();
      const below = window.innerHeight - rect.bottom;
      const above = below < 280 && rect.top > below;
      panel.style.left =
        Math.max(
          8,
          Math.min(rect.left, window.innerWidth - panel.offsetWidth - 8),
        ) + "px";
      panel.style.maxHeight =
        Math.min(340, Math.max(100, (above ? rect.top : below) - 12)) + "px";
      panel.style.top = above ? "auto" : rect.bottom + 4 + "px";
      panel.style.bottom = above
        ? window.innerHeight - rect.top + 4 + "px"
        : "auto";
    };
    position();

    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [enabled]);

  return menu;
}
