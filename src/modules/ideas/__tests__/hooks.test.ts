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

  it("only writes changed positions in affected columns", async () => {
    const a = makeIdea("a"),
      b = makeIdea("b", { order: 1 }),
      c = makeIdea("c", { status: "archived", order: 9 });
    const api = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [a, b, c] }),
      })
      .mockResolvedValue({ ok: true });
    global.fetch = api;
    const { result } = renderHook(() => useIdeaBoard({ showToast: vi.fn() }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    const before = result.current.ideas;
    await act(async () => {
      await result.current.handleReorder(
        [makeIdea("b"), makeIdea("a", { order: 1 }), before[2]],
        before,
      );
    });
    expect(
      api.mock.calls.slice(1).map(([url, options]) => [url, options.method]),
    ).toEqual([
      ["/api/content/b", "PATCH"],
      ["/api/content/a", "PATCH"],
    ]);
    expect(result.current.getIdea("c")?.payload.order).toBe(9);
  });

  it("persists consecutive deletions independently and restores only failed deletes", async () => {
    const api = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: [makeIdea("a"), makeIdea("b", { order: 1 })],
        }),
      })
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: false });
    global.fetch = api;
    const { result } = renderHook(() => useIdeaBoard({ showToast: vi.fn() }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    vi.useFakeTimers();
    act(() => result.current.handleDelete("a"));
    act(() => result.current.handleDelete("b"));
    expect(result.current.ideas).toHaveLength(0);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5100);
    });
    expect(
      api.mock.calls.slice(1).map(([url, options]) => [url, options.method]),
    ).toEqual([
      ["/api/content/a", "DELETE"],
      ["/api/content/b", "DELETE"],
    ]);
    expect(result.current.ideas.map((i) => i._id)).toEqual(["b"]);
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

  it("promotes an idea to archived without refetching the board", async () => {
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
      expect.objectContaining({ method: "PATCH" }),
    );
    expect(showToast).toHaveBeenCalledWith(
      "Marked for portfolio and archived",
      "success",
    );
  });
});

describe("useIdeaForm", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("validates required title and creates a new idea", async () => {
    const onSaved = vi.fn();
    const showToast = vi.fn();

    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: { _id: "new", success: true } }),
    } as Response);

    const { result } = renderHook(() =>
      useIdeaForm({
        getIdea: () => undefined,
        defaultStatus: "raw",
        defaultPriority: "medium",
        onSaved,
        nextOrder: () => 0,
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
    expect(onSaved).toHaveBeenCalledWith(
      expect.objectContaining({ _id: "new" }),
    );
    expect(showToast).toHaveBeenCalledWith("Idea added", "success");
    expect(result.current.showForm).toBe(false);
  });

  it("populates form fields on edit and submits PUT", async () => {
    const existing = makeIdea("idea-1", {
      title: "Original",
      promoted_at: "2026-01-01T00:00:00.000Z",
      promoted_to_portfolio: true,
      tags: ["one", "two"],
    });
    const onSaved = vi.fn();
    const showToast = vi.fn();

    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: { _id: "new", success: true } }),
    } as Response);

    const { result } = renderHook(() =>
      useIdeaForm({
        getIdea: () => existing,
        defaultStatus: "raw",
        defaultPriority: "medium",
        onSaved,
        nextOrder: () => 0,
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
    expect(onSaved).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({
          promoted_at: existing.payload.promoted_at,
        }),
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
