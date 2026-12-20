import { afterEach, describe, expect, it, vi } from "vitest";
import { capture, sceneWriter } from "../scene";
import type { ExcalidrawApi } from "../types";

describe("whiteboard scene persistence", () => {
  afterEach(() => vi.useRealTimers());
  it("doesn't save on an unchanged exit and coalesces drawing changes", async () => {
    vi.useFakeTimers();
    const save = vi.fn().mockResolvedValue(undefined);
    const writer = sceneWriter(save, vi.fn());
    expect(await writer.flush()).toBe(true);
    writer.changed();
    await vi.advanceTimersByTimeAsync(1200);
    writer.changed();
    await vi.advanceTimersByTimeAsync(1200);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(700);
    expect(save).toHaveBeenCalledTimes(1);
    expect(writer.pending()).toBe(false);
  });
  it("waits for newer edits before allowing the user to leave", async () => {
    let finish!: () => void;
    const save = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            finish = resolve;
          }),
      )
      .mockResolvedValue(undefined);
    const writer = sceneWriter(save, vi.fn());
    writer.changed();
    const first = writer.flush();
    writer.changed();
    writer.changed();
    const leaving = writer.flush();
    expect(save).toHaveBeenCalledTimes(1);
    finish();
    expect(await first).toBe(true);
    expect(await leaving).toBe(true);
    expect(save).toHaveBeenCalledTimes(2);
  });
  it("keeps failed writes pending until a successful retry", async () => {
    const report = vi.fn();
    const writer = sceneWriter(
      vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValue(undefined),
      report,
    );
    writer.changed();
    expect(await writer.flush()).toBe(false);
    expect(writer.pending()).toBe(true);
    expect(report).toHaveBeenLastCalledWith("failed");
    expect(await writer.flush()).toBe(true);
    expect(writer.pending()).toBe(false);
  });
  it("keeps attachments and saved preferences, excluding deleted shapes and transient state", () => {
    const api = {
      getSceneElements: () => [{ id: 1 }, { id: 2, isDeleted: true }],
      getFiles: () => ({ a: { id: "a" } }),
      getAppState: () => ({
        zoom: { value: 0.4 },
        collaborators: new Map(),
        scrollX: 20,
      }),
    } as unknown as ExcalidrawApi;
    expect(capture(api)).toEqual({
      elements: [{ id: 1 }],
      files: { a: { id: "a" } },
      app_state: { zoom: { value: 0.4 }, scrollX: 20 },
    });
    expect(() =>
      capture({
        ...api,
        getFiles: () => {
          throw new Error("file read failed");
        },
      }),
    ).toThrow("file read failed");
  });
});
