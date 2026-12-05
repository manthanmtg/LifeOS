"use client";

import { useEffect, useRef, useState } from "react";

export interface SweepResult {
  created: number;
  skipped: number;
  failed?: number;
}

export interface UseRecurringSweepResult {
  running: boolean;
  error: string | null;
  result: SweepResult | null;
}

async function postDueExpenses(): Promise<SweepResult> {
  const response = await fetch("/api/expenses/auto-post", { method: "POST" });
  if (!response.ok) throw new Error("Could not post scheduled expenses.");
  const { data } = await response.json();
  return data;
}

export function useRecurringSweep(enabled: boolean): UseRecurringSweepResult {
  const [state, setState] = useState<UseRecurringSweepResult>({
    running: true,
    error: null,
    result: null,
  });
  const request = useRef<Promise<SweepResult> | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    request.current ??= postDueExpenses();
    void request.current.then(
      (result) => {
        if (cancelled) return;
        setState({
          running: false,
          error: result?.failed
            ? `${result.failed} schedule(s) could not be posted. Reopen Expenses to retry.`
            : null,
          result: result ?? null,
        });
      },
      () => {
        if (!cancelled)
          setState({
            running: false,
            error: "Could not post scheduled expenses.",
            result: null,
          });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return state;
}
