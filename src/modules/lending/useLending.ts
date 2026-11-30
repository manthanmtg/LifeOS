"use client";

import { useEffect, useState } from "react";
import { getLending } from "./client";
import type { LendingData } from "./model";

export function useLending(person?: string) {
  const [data, setData] = useState<LendingData | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getLending(controller.signal, person)
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Unable to load lending records.");
      });
    return () => controller.abort();
  }, [person, attempt]);

  function retry() {
    setError("");
    setAttempt((value) => value + 1);
  }

  return { data, setData, error, retry };
}
