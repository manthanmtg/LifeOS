"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import type { ToastType } from "@/components/ui/Toast";
import { type IdeaRecord } from "../shared";
import { normalizeIdeaBoardOrder } from "../dnd";

export type IdeaToastAction = {
  label: string;
  onClick: () => void;
};

export type ShowIdeaToast = (
  message: string,
  type?: ToastType,
  action?: IdeaToastAction,
) => void;

interface UseIdeaBoardOptions {
  showToast: ShowIdeaToast;
}

/**
 * Manages Ideas board state, fetching, reordering, soft-undo deletion, and promotion.
 */
export function useIdeaBoard({ showToast }: UseIdeaBoardOptions) {
  const [ideas, setIdeas] = useState<IdeaRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [isPromotingId, setIsPromotingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const deleteTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastDeletedIdeaRef = useRef<{
    idea: IdeaRecord;
    index: number;
  } | null>(null);

  const fetchIdeas = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/content?module_type=idea");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to fetch ideas");

      const unsorted = (data.data || []) as IdeaRecord[];
      const sorted = [...unsorted].sort((a, b) => {
        if (a.payload.order !== undefined && b.payload.order !== undefined) {
          return a.payload.order - b.payload.order;
        }

        return (
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
      });

      setIdeas(normalizeIdeaBoardOrder(sorted));
    } catch (error: unknown) {
      console.error("fetchIdeas failed:", error);
      showToast("Could not load ideas", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void fetchIdeas();
  }, [fetchIdeas]);

  const handleReorder = useCallback(
    async (nextIdeas: IdeaRecord[]) => {
      try {
        const normalizedIdeas = normalizeIdeaBoardOrder(nextIdeas);

        await Promise.all(
          normalizedIdeas.map(async (idea) => {
            const payload = {
              ...idea.payload,
              order: idea.payload.order ?? 0,
            };

            const response = await fetch(`/api/content/${idea._id}`, {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ payload }),
            });

            if (!response.ok) {
              throw new Error(`Failed to persist order for ${idea._id}`);
            }
          }),
        );
      } catch (error) {
        console.error("Failed to persist reorder:", error);
        showToast("Could not save board order", "error");
      }
    },
    [showToast],
  );

  const handleUndoDelete = useCallback(() => {
    if (deleteTimeoutRef.current) {
      clearTimeout(deleteTimeoutRef.current);
      deleteTimeoutRef.current = null;
    }

    const lastDeleted = lastDeletedIdeaRef.current;
    if (!lastDeleted) return;

    setIdeas((prev) => {
      const updated = [...prev];
      updated.splice(lastDeleted.index, 0, lastDeleted.idea);
      const nextIdeas = normalizeIdeaBoardOrder(updated);
      void handleReorder(nextIdeas);
      return nextIdeas;
    });

    lastDeletedIdeaRef.current = null;
    setTimeout(() => showToast("Deletion undone", "success"), 50);
  }, [handleReorder, showToast]);

  const handleDelete = useCallback(
    async (id: string) => {
      const ideaToDelete = ideas.find((idea) => idea._id === id);
      if (!ideaToDelete) return;

      const index = ideas.findIndex((idea) => idea._id === id);
      setIdeas((prev) => {
        const nextIdeas = normalizeIdeaBoardOrder(
          prev.filter((idea) => idea._id !== id),
        );
        void handleReorder(nextIdeas);
        return nextIdeas;
      });

      lastDeletedIdeaRef.current = { idea: ideaToDelete, index };
      setConfirmDeleteId(null);

      if (deleteTimeoutRef.current) {
        clearTimeout(deleteTimeoutRef.current);
      }

      deleteTimeoutRef.current = setTimeout(async () => {
        try {
          const response = await fetch(`/api/content/${id}`, {
            method: "DELETE",
          });
          if (!response.ok) throw new Error("Delete failed");
          lastDeletedIdeaRef.current = null;
        } catch (error) {
          console.error("Delayed delete failed:", error);
          showToast("Could not delete idea", "error");
        }
      }, 5000);

      showToast("Idea deleted", "success", {
        label: "Undo",
        onClick: handleUndoDelete,
      });
    },
    [handleReorder, handleUndoDelete, ideas, showToast],
  );

  const handlePromote = useCallback(
    async (idea: IdeaRecord) => {
      const payload = {
        ...idea.payload,
        status: "archived" as const,
        promoted_to_portfolio: true,
        promoted_at: new Date().toISOString(),
      };

      setIsPromotingId(idea._id);
      try {
        const response = await fetch(`/api/content/${idea._id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ payload }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Promotion failed");

        await fetchIdeas();
        showToast("Idea promoted to portfolio", "success");
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : "Failed to promote";
        showToast(message, "error");
      } finally {
        setIsPromotingId(null);
      }
    },
    [fetchIdeas, showToast],
  );

  return {
    ideas,
    setIdeas,
    loading,
    isPromotingId,
    confirmDeleteId,
    setConfirmDeleteId,
    fetchIdeas,
    handleReorder,
    handleUndoDelete,
    handleDelete,
    handlePromote,
  };
}
