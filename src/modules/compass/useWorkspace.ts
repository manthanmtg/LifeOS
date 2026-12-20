"use client";
import { useEffect, useRef, useState } from "react";
import type { CompassTask } from "./types";
import { updateTask, type Payload } from "./board";

export function useWorkspace(
  task: CompassTask,
  onUpdate: (t: CompassTask) => void,
  onClose: () => void,
) {
  const [payload, render] = useState(task.payload);
  const [state, setState] = useState<
    "Saved" | "Unsaved" | "Saving…" | "Save failed"
  >("Saved");
  const saved = useRef(task);
  const draft = useRef(task.payload);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const running = useRef(false);
  const finish = useRef<((task: CompassTask) => void) | undefined>(undefined);
  const [closing, setClosing] = useState(false);

  useEffect(() => () => clearTimeout(timer.current), []);
  // Keep writes in order. Closing while saving waits for the newest draft too.
  async function flush() {
    clearTimeout(timer.current);
    if (running.current) return;
    running.current = true;
    try {
      while (saved.current.payload !== draft.current) {
        const next = draft.current;
        if (
          !next.title.trim() ||
          next.checklist.some((item) => !item.text.trim())
        )
          throw new Error("A title is required.");
        setState("Saving…");
        const updated = await updateTask(saved.current, next);
        saved.current = updated;
        onUpdate(updated);
      }
      setState("Saved");
      finish.current?.(saved.current);
    } catch {
      finish.current = undefined;
      setClosing(false);
      setState("Save failed");
    } finally {
      running.current = false;
    }
  }
  function update(patch: Partial<Payload>) {
    if (finish.current) return;
    draft.current = { ...draft.current, ...patch };
    render(draft.current);
    setState("Unsaved");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 650);
  }
  function close(after: (task: CompassTask) => void = onClose) {
    if (finish.current) return;
    if (!running.current && draft.current === saved.current.payload) {
      after(saved.current);
      return;
    }
    finish.current = after;
    setClosing(true);
    void flush();
  }
  return { payload, update, state, closing, close, retry: flush };
}
