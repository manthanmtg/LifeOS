import { renderHook, waitFor } from "@testing-library/react";
import { act, type FormEvent } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DragEndEvent, DragStartEvent } from "@dnd-kit/core";
import type { IdeaRecord } from "../shared";
import { useIdeaBoard } from "../hooks/useIdeaBoard";
import { useIdeaForm } from "../hooks/useIdeaForm";
import { useIdeaDragAndDrop } from "../hooks/useIdeaDragAndDrop";

const makeIdea = (
  id: string,
  overrides: Partial<IdeaRecord["payload"]> = {},
): IdeaRecord => ({
  _id: id,
  created_at: "2026-06-01T10:00:00.000Z",
  updated_at: "2026-06-01T10:00:00.000Z",
  payload: {
    title: `Idea ${id}`,
    description: "Details",
    notes: "Notes",
    category: "Product",
    status: "raw",
    tags: ["alpha"],
    priority: "medium",
    promoted_to_portfolio: false,
    order: 0,
    ...overrides,
  },
});

describe("useIdeaBoard", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("fetches and normalizes ideas on mount", async () => {
    const showToast = vi.fn();
    const ideaA = makeIdea("a", { status: "raw", order: 3 });
    const ideaB = makeIdea("b", { status: "raw", order: 1 });

    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: [ideaA, ideaB] }),
    } as Response);

    const { result } = renderHook(() => useIdeaBoard({ showToast }));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.ideas.map((i) => i._id)).toEqual(["b", "a"]);
    expect(result.current.ideas.map((i) => i.payload.order)).toEqual([0, 1]);
    expect(showToast).not.toHaveBeenCalled();
  });

  it("supports soft delete with undo before the timer fires", async () => {
    const showToast = vi.fn();
    const ideaA = makeIdea("a", { order: 0 });
    const ideaB = makeIdea("b", { order: 1 });

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [ideaA, ideaB] }),
    } as Response);

    const { result } = renderHook(() => useIdeaBoard({ showToast }));
    await waitFor(() => expect(result.current.loading).toBe(false));

    vi.useFakeTimers();

    await act(async () => {
      await result.current.handleDelete("a");
    });

    expect(result.current.ideas.map((i) => i._id)).toEqual(["b"]);
    expect(showToast).toHaveBeenCalledWith(
      "Idea deleted",
      "success",
      expect.objectContaining({ label: "Undo" }),
    );

    act(() => {
      result.current.handleUndoDelete();
    });

    expect(result.current.ideas.map((i) => i._id)).toEqual(["a", "b"]);

    await act(async () => {
      vi.advanceTimersByTime(5100);
    });

    expect(global.fetch).not.toHaveBeenCalledWith(
      "/api/content/a",
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("promotes an idea to archived and refreshes board", async () => {
    const showToast = vi.fn();
    const ideaA = makeIdea("a", { status: "exploring" });

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [ideaA] }),
    } as Response);

    const { result } = renderHook(() => useIdeaBoard({ showToast }));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.handlePromote(ideaA);
    });

    expect(global.fetch).toHaveBeenCalledWith(
      "/api/content/a",
      expect.objectContaining({ method: "PUT" }),
    );
    expect(showToast).toHaveBeenCalledWith(
      "Idea promoted to portfolio",
      "success",
    );
  });
});

describe("useIdeaForm", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("validates required title and creates a new idea", async () => {
    const fetchIdeas = vi.fn().mockResolvedValue(undefined);
    const showToast = vi.fn();

    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: {} }),
    } as Response);

    const { result } = renderHook(() =>
      useIdeaForm({
        ideas: [],
        defaultStatus: "raw",
        defaultPriority: "medium",
        fetchIdeas,
        showToast,
      }),
    );

    const fakeEvent = { preventDefault: vi.fn() } as unknown as FormEvent;

    await act(async () => {
      await result.current.handleSubmit(fakeEvent);
    });

    expect(result.current.formError).toBe("Title required");

    act(() => {
      result.current.setTitle("New Concept");
      result.current.setTagsInput("ai, tools");
    });

    await act(async () => {
      await result.current.handleSubmit(fakeEvent);
    });

    expect(global.fetch).toHaveBeenCalledWith(
      "/api/content",
      expect.objectContaining({ method: "POST" }),
    );
    expect(fetchIdeas).toHaveBeenCalledTimes(1);
    expect(showToast).toHaveBeenCalledWith("Idea added", "success");
    expect(result.current.showForm).toBe(false);
  });

  it("populates form fields on edit and submits PUT", async () => {
    const existing = makeIdea("idea-1", {
      title: "Original",
      promoted_to_portfolio: true,
      tags: ["one", "two"],
    });
    const fetchIdeas = vi.fn().mockResolvedValue(undefined);
    const showToast = vi.fn();

    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: {} }),
    } as Response);

    const { result } = renderHook(() =>
      useIdeaForm({
        ideas: [existing],
        defaultStatus: "raw",
        defaultPriority: "medium",
        fetchIdeas,
        showToast,
      }),
    );

    act(() => {
      result.current.handleEdit(existing);
    });

    expect(result.current.showForm).toBe(true);
    expect(result.current.editingId).toBe("idea-1");
    expect(result.current.tagsInput).toBe("one, two");

    act(() => {
      result.current.setTitle("Updated");
    });

    const fakeEvent = { preventDefault: vi.fn() } as unknown as FormEvent;
    await act(async () => {
      await result.current.handleSubmit(fakeEvent);
    });

    expect(global.fetch).toHaveBeenCalledWith(
      "/api/content/idea-1",
      expect.objectContaining({
        method: "PUT",
        body: expect.stringContaining('"promoted_to_portfolio":true'),
      }),
    );
    expect(showToast).toHaveBeenCalledWith("Idea updated", "success");
  });
});

describe("useIdeaDragAndDrop", () => {
  it("tracks active idea, restores snapshot on cancel, and triggers delete confirmation on delete drop", () => {
    const initial = [makeIdea("a", { order: 0 }), makeIdea("b", { order: 1 })];
    let current = initial;
    const setIdeas = vi.fn((updater) => {
      current = typeof updater === "function" ? updater(current) : updater;
    });
    const handleReorder = vi.fn().mockResolvedValue(undefined);
    const setConfirmDeleteId = vi.fn();

    const { result } = renderHook(() =>
      useIdeaDragAndDrop({
        ideas: current,
        setIdeas,
        grouped: { raw: current, reviewing: [], archived: [] },
        statusFilter: "all",
        handleReorder,
        setConfirmDeleteId,
      }),
    );

    act(() => {
      result.current.handleDragStart({
        active: { id: "a" },
      } as unknown as DragStartEvent);
    });

    expect(result.current.activeId).toBe("a");
    expect(result.current.activeIdea?._id).toBe("a");

    act(() => {
      result.current.handleDragCancel();
    });

    expect(result.current.activeId).toBeNull();
    expect(setIdeas).toHaveBeenCalledWith(initial);

    act(() => {
      result.current.handleDragStart({
        active: { id: "b" },
      } as unknown as DragStartEvent);
      result.current.handleDragEnd({
        active: { id: "b" },
        over: { id: "delete" },
      } as unknown as DragEndEvent);
    });

    expect(setConfirmDeleteId).toHaveBeenCalledWith("b");
    expect(handleReorder).not.toHaveBeenCalled();
  });
});
