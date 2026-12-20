"use client";
import { useEffect, useState } from "react";
import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

export function useSummary<T>(query: string | null, revision: number) {
  const [result, set] = useState<{
    query: string;
    revision: number;
    data?: T;
    error?: boolean;
  }>();
  useEffect(() => {
    if (!query) return;
    const ac = new AbortController();
    fetchWidgetSummary("/api/widgets/summary?" + query, { signal: ac.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const { data } = await r.json();
        if (!data?.asOf) throw Error();
        if (!ac.signal.aborted) set({ query, revision, data });
      })
      .catch(() => {
        if (!ac.signal.aborted) set({ query, revision, error: true });
      });
    return () => ac.abort();
  }, [query, revision]);
  return result?.query === query && result?.revision === revision
    ? result
    : undefined;
}
