"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TodoDocument, TodoPayload } from "./types";

export function useTodos() {
  const [todos, setTodos] = useState<TodoDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const [busy, setBusy] = useState<string[]>([]);
  const [pending, setPending] = useState<TodoDocument[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const [notice, notify] = useState<{
    message: string;
    type: "error" | "success";
  }>();
  const dismiss = useCallback(() => notify(undefined), []);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch("/api/content?module_type=todo", {
          signal: controller.signal,
        });
        const body = await res.json();
        if (!res.ok || !Array.isArray(body.data)) throw new Error();
        if (!controller.signal.aborted) setTodos(body.data);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);
  function reload() {
    setLoading(true);
    setFailed(false);
    retry((n) => n + 1);
  }

  const save = useCallback(
    async (payload: TodoPayload, existing?: TodoDocument) => {
      const res = await fetch(
        existing ? "/api/content/" + existing._id : "/api/content",
        {
          method: existing ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            existing
              ? { payload }
              : { module_type: "todo", is_public: false, payload },
          ),
        },
      );
      if (!res.ok) throw new Error("Task save failed");
      const { data } = await res.json();
      if (existing) {
        // PUT returns an acknowledgement, not a replacement document.
        if (!data?.success) throw new Error("Task update failed");
        setTodos((current) =>
          current.map((t) => (t._id === existing._id ? { ...t, payload } : t)),
        );
      } else {
        if (!data?._id || !data.payload)
          throw new Error("Task creation failed");
        setTodos((current) => [data, ...current]);
      }
    },
    [],
  );

  const toggle = useCallback(
    async (todo: TodoDocument) => {
      const id = todo._id;
      const completed = !todo.payload.completed;
      setBusy((current) => [...current, id]);
      try {
        await save(
          {
            ...todo.payload,
            completed,
            completed_at: completed ? new Date().toISOString() : undefined,
          },
          todo,
        );
        notify({
          message: completed ? "Task completed" : "Task reopened",
          type: "success",
        });
      } catch {
        notify({
          message: "Couldn’t update this task. Please try again.",
          type: "error",
        });
      } finally {
        setBusy((current) => current.filter((key) => key !== id));
      }
    },
    [save],
  );

  // Exclude pending deletions from the list for the entire undo window.
  async function remove(items: TodoDocument[]) {
    const results = await Promise.allSettled(
      items.map(async (item) => {
        const res = await fetch("/api/content/" + item._id, {
          method: "DELETE",
        });
        if (!res.ok) throw new Error("Delete failed");
      }),
    );
    const failed = items.filter((_, i) => results[i].status === "rejected");
    if (failed.length) {
      setTodos((current) => [...failed, ...current]);
      notify({
        message: "Some tasks couldn’t be deleted and were restored.",
        type: "error",
      });
    }
  }
  function deleteTasks(items: TodoDocument[], allowUndo: boolean) {
    const ids = new Set(items.map((t) => t._id));
    setTodos((current) => current.filter((t) => !ids.has(t._id)));
    if (!allowUndo) {
      void remove(items);
      return;
    }
    const [task] = items;
    setPending((current) => [...current, task]);
    const timer = setTimeout(() => {
      timers.current.delete(task._id);
      setPending((current) => current.filter((t) => t._id !== task._id));
      void remove([task]);
    }, 5000);
    timers.current.set(task._id, timer);
  }
  function undo() {
    const restored = pending.filter((t) => timers.current.has(t._id));
    timers.current.forEach((timer) => clearTimeout(timer));
    timers.current.clear();
    setPending([]);
    setTodos((current) => [...restored, ...current]);
  }
  return {
    todos,
    loading,
    failed,
    reload,
    notice,
    dismiss,
    busy,
    save,
    toggle,
    deleteTasks,
    pending,
    undo,
  };
}
