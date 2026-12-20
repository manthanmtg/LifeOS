import { renderHook, act } from "@testing-library/react";
import { vi, it, expect, afterEach, beforeEach } from "vitest";
import { sendNote } from "../client";
import { NoteSchema, type NoteRecord } from "../model";
import { useDraft } from "../useDraft";
vi.mock("../client", () => ({ sendNote: vi.fn() }));
const initial: NoteRecord = {
  id: "abc",
  version: "one",
  updated_at: "",
  payload: NoteSchema.parse({ name: "Plan" }),
};

beforeEach(() => {
  vi.resetAllMocks();
});
afterEach(() => {
  vi.useRealTimers();
});
it("coalesces typing and saves in-flight edits against the newest version", async () => {
  vi.useFakeTimers();
  const onSaved = vi.fn();
  const { result } = renderHook(() => useDraft(initial, onSaved));
  let finish!: (value: NoteRecord) => void;
  vi.mocked(sendNote)
    .mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    )
    .mockResolvedValueOnce({ ...initial, version: "three" });
  act(() => {
    result.current.edit({ body: "a" });
    result.current.edit({ body: "ab" });
    vi.advanceTimersByTime(600);
    result.current.edit({ body: "abc" });
  });
  expect(sendNote).toHaveBeenCalledTimes(1);
  expect(sendNote).toHaveBeenCalledWith(
    expect.objectContaining({ input: expect.objectContaining({ body: "ab" }) }),
    initial,
  );
  await act(async () => {
    finish({ ...initial, version: "two" });
    await result.current.flush();
  });
  expect(sendNote).toHaveBeenCalledTimes(2);
  expect(sendNote).toHaveBeenLastCalledWith(
    expect.objectContaining({
      input: expect.objectContaining({ body: "abc" }),
    }),
    expect.objectContaining({ version: "two" }),
  );
  expect(result.current.status).toBe("Saved");
});
it("keeps unsaved text and blocks switching on a failed write", async () => {
  const save = vi.fn();
  const { result } = renderHook(() => useDraft(initial, save));
  vi.mocked(sendNote).mockRejectedValue(new Error("conflict"));
  act(() => result.current.edit({ body: "draft" }));
  await act(async () => {
    expect(await result.current.flush()).toBe(false);
  });
  expect(result.current.draft.body).toBe("draft");
  expect(result.current.error).toBe("conflict");
  expect(save).not.toHaveBeenCalled();
});
