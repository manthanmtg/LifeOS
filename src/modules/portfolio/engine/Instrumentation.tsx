"use client";
import { useEffect } from "react";
export default function Instrumentation() {
  useEffect(() => {
    const root = document.querySelector("[data-portfolio]");
    function record(event: Event) {
      if (!(event.target instanceof Element)) return;
      const target = event.target.closest("a,summary");
      if (!target) return;
      const label = target.matches("summary")
        ? "case-study"
        : target.closest("section")?.id ||
          (target.getAttribute("href") === "/resume" ? "resume" : "navigation");
      void import("@/lib/analytics").then(({ trackEvent }) =>
        trackEvent({ module: "portfolio", action: "click", label }),
      );
    }
    root?.addEventListener("click", record);
    return () => root?.removeEventListener("click", record);
  }, []);
  return null;
}
