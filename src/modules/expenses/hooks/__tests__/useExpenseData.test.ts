import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useExpenseData } from "../useExpenseData";

describe("useExpenseData", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: [] }),
    });
  });

  it("keeps its returned object referentially stable across re-renders", async () => {
    const { result, rerender } = renderHook(() => useExpenseData());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    const settled = result.current;
    rerender();

    expect(result.current).toBe(settled);
  });
});
