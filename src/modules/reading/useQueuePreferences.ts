"use client";

import { useEffect, useState } from "react";

const key = "reading-queue-preferences";
type Preferences = { compact: boolean; snoozed: string[]; until: number };

function getPreferences(): Preferences {
  const defaults = { compact: false, snoozed: [], until: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!saved) return defaults;
    const active =
      Number.isFinite(saved.until) &&
      saved.until > Date.now() &&
      Array.isArray(saved.snoozed);
    return {
      compact: saved.compact === true,
      snoozed: active ? saved.snoozed : [],
      until: active ? saved.until : 0,
    };
  } catch {
    return defaults;
  }
}

export function useQueuePreferences() {
  const [prefs, setPrefs] = useState(getPreferences);
  useEffect(() => {
    if (!prefs.until) return;
    const timer = window.setTimeout(
      () => setPrefs((prev) => ({ ...prev, until: 0, snoozed: [] })),
      Math.max(0, prefs.until - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [prefs.until]);
  function save(next: Preferences) {
    setPrefs(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Browsers with storage disabled still get session preferences.
    }
  }
  function snooze(id: string) {
    const snoozed = prefs.snoozed.includes(id)
      ? prefs.snoozed.filter((value) => value !== id)
      : [...prefs.snoozed, id];
    save({ ...prefs, snoozed, until: new Date().setHours(24, 0, 0, 0) });
  }
  return {
    ...prefs,
    snooze,
    toggleCompact: () => save({ ...prefs, compact: !prefs.compact }),
  };
}
