"use client";

import { useEffect, useRef } from "react";

// Resolve a dashboard link only against the records already loaded by the
// destination module. Reloading the list after a save must not reopen it.
export function useDashboardItem<T extends { _id: string }>(
  items: T[],
  open: (item: T) => void,
) {
  const handled = useRef(false);
  useEffect(() => {
    if (handled.current || !items.length) return;
    const id = new URLSearchParams(window.location.search).get("id");
    const item = id && items.find((row) => row._id === id);
    if (item) {
      handled.current = true;
      open(item);
    }
  }, [items, open]);
}
