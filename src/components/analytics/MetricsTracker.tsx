"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import {
  browserPath,
  browserDevice,
  browserModule,
} from "@/lib/metrics/contract";

export default function MetricsTracker() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);
  const started = useRef<number | null>(null);
  useEffect(() => {
    const path = browserPath(pathname);
    if (last.current === path) return;
    last.current = path;
    if (!path) {
      started.current = null;
      return;
    }
    // Reserve the first visit synchronously, even during Strict Mode effect replay.
    const first = started.current === null;
    if (first) started.current = Date.now();
    void import("@/lib/analytics")
      .then(({ trackEvent }) =>
        trackEvent({
          module: browserModule(path),
          action: first ? "session_start" : "page_view",
          path,
        }),
      )
      .catch(() => {});
  }, [pathname]);

  useEffect(() => {
    function end(event: PageTransitionEvent) {
      const path = last.current;
      if (event.persisted || !path || started.current === null) return;
      const value = Date.now() - started.current;
      started.current = null;
      const body = JSON.stringify({
        module: "core",
        action: "session_end",
        value,
        path,
        device_type: browserDevice(window.innerWidth),
      });
      try {
        if (!navigator.sendBeacon?.("/api/metrics", body)) {
          void fetch("/api/metrics", {
            method: "POST",
            body,
            keepalive: true,
          }).catch(() => {});
        }
      } catch {
        /* navigation must not depend on telemetry */
      }
    }
    window.addEventListener("pagehide", end);
    return () => window.removeEventListener("pagehide", end);
  }, []);
  return null;
}
