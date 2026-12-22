"use client";

import {
  type BrowserEvent,
  interactionLabel,
  browserDevice,
  browserPath,
  browserModule,
  referrerOrigin,
} from "./metrics/contract";

/** Browser-only interactions. Successful writes are collected by the server. */
export const trackEvent = async (event: BrowserEvent) => {
  if (typeof window === "undefined") return;

  try {
    const path = browserPath(event.path || window.location.pathname);
    if (!path || !browserPath(window.location.pathname)) return;
    const payload = {
      action: event.action,
      label: interactionLabel(event),
      module: event.module ?? browserModule(path),
      path,
      referrer: referrerOrigin(document.referrer),
      device_type: browserDevice(window.innerWidth),
    };

    // Fire and forget
    fetch("/api/metrics", {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => {}); // Explicitly catch to prevent unhandled rejections
  } catch {
    // Silently fail to not interrupt user experience
  }
};
