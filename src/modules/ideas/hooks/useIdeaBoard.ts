"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ToastType } from "@/components/ui/Toast";
import type { IdeaRecord, IdeaBoardStatus } from "../shared";
import { normalizeIdeaBoardOrder } from "../dnd";

export type IdeaToastAction = { label: string; onClick: () => void };
export type ShowIdeaToast = (
  message: string,
  type?: ToastType,
  action?: IdeaToastAction,
) => void;
type Payload = IdeaRecord["payload"];
async function patch(id: string, payload: Partial<Payload>) {
  const response = await fetch("/api/content/" + id, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ payload }),
  });
  if (!response.ok) throw new Error("Update failed");
}
export function useIdeaBoard({ showToast }: { showToast: ShowIdeaToast }) {
  const [ideas, setIdeas] = useState<IdeaRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, fail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const deferred = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const undo = useRef<(() => void) | null>(null);
  const request = useRef<AbortController | null>(null);
  // Keep server positions separate from the normalized drag preview.
  const stored = useRef(new Map<string, IdeaRecord>());
  const fetchIdeas = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    fail(false);
    try {
      const res = await fetch("/api/content?module_type=idea", {
        signal: controller.signal,
      });
      const { data } = await res.json();
      if (!res.ok || !Array.isArray(data)) throw new Error();
      if (controller.signal.aborted) return;
      const rows: IdeaRecord[] = data.filter(
        (item) => !deferred.current.has(item._id),
      );
      stored.current = new Map(rows.map((row) => [row._id, row]));
      setIdeas(normalizeIdeaBoardOrder(rows));
    } catch {
      if (!controller.signal.aborted) fail(true);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);
  useEffect(() => {
    void fetchIdeas();
    return () => request.current?.abort();
  }, [fetchIdeas]);

  function saved(item: IdeaRecord) {
    stored.current.set(item._id, item);
    const records = new Map(stored.current);
    setIdeas((prev) =>
      normalizeIdeaBoardOrder([
        ...prev
          .filter((t) => t._id !== item._id)
          .map((row) => records.get(row._id) ?? row),
        item,
      ]),
    );
  }
  function nextOrder(status: IdeaBoardStatus) {
    let max = -1;
    for (const { payload: p } of stored.current.values())
      if (p.status === status) max = Math.max(max, p.order ?? -1);
    return max + 1;
  }
  async function change(
    idea: IdeaRecord,
    status: IdeaBoardStatus,
    promote = false,
  ) {
    if (busy) return false;
    const changes: Partial<Payload> = { status, order: nextOrder(status) };
    if (promote) {
      changes.promoted_to_portfolio = true;
      changes.promoted_at = new Date().toISOString();
    }
    setBusy(true);
    try {
      await patch(idea._id, changes);
      saved({
        ...idea,
        updated_at: new Date().toISOString(),
        payload: { ...idea.payload, ...changes },
      });
      if (promote) showToast("Marked for portfolio and archived", "success");
      return true;
    } catch {
      showToast("Couldn’t update the idea. Please retry.", "error");
      return false;
    } finally {
      setBusy(false);
    }
  }

  const handleReorder = useCallback(
    async (next: IdeaRecord[], before: IdeaRecord[]) => {
      const original = new Map(before.map((t) => [t._id, t.payload]));
      const affected = new Set<IdeaBoardStatus>();
      for (const row of next) {
        const prev = original.get(row._id);
        if (
          prev &&
          (prev.status !== row.payload.status ||
            prev.order !== row.payload.order)
        ) {
          affected.add(prev.status);
          affected.add(row.payload.status);
        }
      }
      const changed = next.filter(({ _id, payload }) => {
        const prev = stored.current.get(_id)?.payload;
        return (
          affected.has(payload.status) &&
          (prev?.status !== payload.status || prev.order !== payload.order)
        );
      });
      if (!changed.length) return;
      setBusy(true);
      const results = await Promise.allSettled(
        changed.map(({ _id, payload }) =>
          patch(_id, { status: payload.status, order: payload.order }),
        ),
      );
      if (results.some((r) => r.status === "rejected")) {
        showToast(
          "Couldn’t save the entire move. Reloading saved positions.",
          "error",
        );
        await fetchIdeas();
      } else {
        const now = new Date().toISOString();
        const ids = new Set(changed.map((t) => t._id));
        changed.forEach((t) =>
          stored.current.set(t._id, { ...t, updated_at: now }),
        );
        setIdeas((rows) =>
          rows.map((t) => (ids.has(t._id) ? { ...t, updated_at: now } : t)),
        );
      }
      setBusy(false);
    },
    [fetchIdeas, showToast],
  );

  function handleDelete(id: string) {
    const idea = ideas.find((i) => i._id === id);
    if (!idea || deferred.current.has(id)) return;
    const previous = stored.current.get(id) ?? idea;
    setIdeas((prev) => prev.filter((i) => i._id !== id));
    setConfirmDeleteId(null);
    function restore() {
      saved(previous);
    }
    // Each removal has its own deadline. A second deletion must not cancel the first.
    let committed = false;
    const timer = setTimeout(async () => {
      committed = true;
      try {
        const res = await fetch("/api/content/" + id, { method: "DELETE" });
        if (!res.ok) throw new Error();
        stored.current.delete(id);
      } catch {
        restore();
        showToast("Couldn’t delete the idea. It has been restored.", "error");
      } finally {
        deferred.current.delete(id);
      }
    }, 5000);
    deferred.current.set(id, timer);
    undo.current = () => {
      if (committed || deferred.current.get(id) !== timer) return;
      clearTimeout(timer);
      deferred.current.delete(id);
      restore();
    };
    showToast("Idea deleted", "success", {
      label: "Undo",
      onClick: undo.current,
    });
  }
  return {
    ideas,
    setIdeas,
    loading,
    failed,
    busy,
    confirmDeleteId,
    setConfirmDeleteId,
    fetchIdeas,
    handleReorder,
    handleDelete,
    handleUndoDelete: () => undo.current?.(),
    handlePromote: (idea: IdeaRecord) => change(idea, "archived", true),
    change,
    saved,
    nextOrder,
    getIdea: (id: string) => stored.current.get(id),
  };
}
