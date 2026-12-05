"use client";

import { useEffect, useRef, useState } from "react";

export interface SweepResult {
  created: number;
  skipped: number;
  templates: { name: string; created: number; skipped: number }[];
}

export interface UseRecurringSweepResult {
  running: boolean;
  error: string | null;
  result: SweepResult | null;
}

/**
 * Fires the lazy recurring auto-post sweep once per dashboard mount.
 * The sweep is idempotent server-side; failures are non-blocking and only
 * surface as a warning chip.
 */
export function useRecurringSweep(enabled: boolean): UseRecurringSweepResult {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SweepResult | null>(null);
  const fired = useRef(false);

  useEffect(() => {
    if (!enabled || fired.current) return;
    fired.current = true;

    let cancelled = false;
    const run = async () => {
      setRunning(true);
      try {
        const res = await fetch("/api/expenses/auto-post", { method: "POST" });
        const data = (await res.json()) as {
          error?: string;
          data?: SweepResult;
        };
        if (!res.ok) {
          throw new Error(data.error || "Recurring auto-post failed");
        }
        if (!cancelled) setResult(data.data ?? { created: 0, skipped: 0, templates: [] });
      } catch (err) {
        console.error("Recurring auto-post sweep failed:", err);
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Recurring auto-post failed",
          );
        }
      } finally {
        if (!cancelled) setRunning(false);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return { running, error, result };
}
