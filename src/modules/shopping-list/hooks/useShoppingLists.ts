"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ParsedShoppingEntry,
  ShoppingListDocument,
  ShoppingListPayload,
} from "../types";
import { createItemId } from "../helpers";
import type { ToastType } from "@/components/ui/Toast";

type Change = (payload: ShoppingListPayload) => ShoppingListPayload;

export function useShoppingLists() {
  const [lists, setLists] = useState<ShoppingListDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [isSaving, setSaving] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    type: ToastType;
    isVisible: boolean;
  }>({ message: "", type: "success", isVisible: false });
  const showToast = useCallback(
    (message: string, type: ToastType = "success") =>
      setToast({ message, type, isVisible: true }),
    [],
  );
  const hideToast = useCallback(
    () => setToast((current) => ({ ...current, isVisible: false })),
    [],
  );
  const pending = useRef(new Map<string, Promise<ShoppingListPayload>>());

  const fetchLists = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const response = await fetch("/api/content?module_type=shopping_list", {
        signal,
      });
      if (!response.ok) throw new Error();
      const { data } = await response.json();
      if (!signal?.aborted) setLists(data ?? []);
    } catch {
      if (!signal?.aborted) setLoadFailed(true);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void fetchLists(controller.signal);
    return () => controller.abort();
  }, [fetchLists]);

  // PUT replaces the whole list. Apply rapid taps immediately, then send each
  // change against the last successful payload so a failed tap stays undone.
  async function updateList(id: string, change: Change) {
    const list = lists.find((l) => l._id === id);
    if (!list) return false;
    setLists((current) =>
      current.map((l) =>
        l._id === id ? { ...l, payload: change(l.payload) } : l,
      ),
    );
    const previous = pending.current.get(id) ?? Promise.resolve(list.payload);
    let success = false;
    const write = previous.then(async (base) => {
      const payload = change(base);
      try {
        const response = await fetch(`/api/content/${id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ payload }),
        });
        if (!response.ok) throw new Error();
        success = true;
        return payload;
      } catch {
        showToast("Couldn’t save changes. Please try again.", "error");
        return base;
      }
    });
    pending.current.set(id, write);
    const payload = await write;
    const last = pending.current.get(id) === write;
    if (last) pending.current.delete(id);
    const updatedAt = new Date().toISOString();
    setLists((current) =>
      current.map((l) =>
        l._id === id
          ? {
              ...l,
              payload: last ? payload : l.payload,
              updated_at: success ? updatedAt : l.updated_at,
            }
          : l,
      ),
    );
    return success;
  }

  async function create(payload: ShoppingListPayload, message: string) {
    setSaving(true);
    try {
      const response = await fetch("/api/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          module_type: "shopping_list",
          is_public: false,
          payload,
        }),
      });
      if (!response.ok) throw new Error();
      const { data } = await response.json();
      setLists((current) => [data, ...current]);
      showToast(message);
      return data as ShoppingListDocument;
    } catch {
      showToast("Couldn’t create list. Please try again.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteList(id: string) {
    setSaving(true);
    try {
      await pending.current.get(id);
      const response = await fetch(`/api/content/${id}`, { method: "DELETE" });
      if (!response.ok) throw new Error();
      setLists((current) => current.filter((l) => l._id !== id));
      showToast("List deleted");
      return true;
    } catch {
      showToast("Failed to delete list", "error");
      return false;
    } finally {
      setSaving(false);
    }
  }

  function handleCreateList(title: string, items: string[] = []) {
    return create(
      {
        title: title.trim(),
        items: items.map((name) => ({
          id: createItemId(),
          name,
          purchased: false,
        })),
        is_completed: false,
      },
      "Shopping list created",
    );
  }

  function handleDuplicateList({ payload }: ShoppingListDocument) {
    return create(
      {
        ...payload,
        title: `${payload.title.slice(0, 193)} (Copy)`,
        is_completed: false,
        completed_at: undefined,
        items: payload.items.map((item) => ({ ...item, purchased: false })),
      },
      "List duplicated",
    );
  }

  async function handleToggleListComplete(list: ShoppingListDocument) {
    const done = !list.payload.is_completed;
    const completed_at = done ? new Date().toISOString() : undefined;
    const saved = await updateList(list._id, (p) => ({
      ...p,
      is_completed: done,
      completed_at,
    }));
    if (saved) showToast(done ? "List marked as completed" : "List restored");
    return saved;
  }

  function handleAddItem(id: string, entries: ParsedShoppingEntry[]) {
    const added = entries.map((entry) => ({
      ...entry,
      id: createItemId(),
      purchased: false,
    }));
    return updateList(id, (p) => ({ ...p, items: [...p.items, ...added] }));
  }

  return {
    lists,
    loading,
    loadFailed,
    fetchLists,
    isSaving,
    toast,
    hideToast,
    handleCreateList,
    handleDeleteList,
    handleDuplicateList,
    handleToggleListComplete,
    handleAddItem,
    handleRename: (id: string, title: string) =>
      updateList(id, (p) => ({ ...p, title })),
    handleEditItem: (id: string, itemId: string, entry: ParsedShoppingEntry) =>
      updateList(id, (p) => ({
        ...p,
        items: p.items.map((i) => (i.id === itemId ? { ...i, ...entry } : i)),
      })),
    handleToggleItem: (id: string, itemId: string, purchased: boolean) =>
      updateList(id, (p) => ({
        ...p,
        items: p.items.map((i) => (i.id === itemId ? { ...i, purchased } : i)),
      })),
    handleDeleteItem: (id: string, itemId: string) =>
      updateList(id, (p) => ({
        ...p,
        items: p.items.filter((i) => i.id !== itemId),
      })),
    handleClearPurchased: (id: string) =>
      updateList(id, (p) => ({
        ...p,
        items: p.items.filter((i) => !i.purchased),
      })),
  };
}
