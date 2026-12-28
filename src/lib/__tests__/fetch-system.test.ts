import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchSystem, invalidateSystem } from "../fetch-system";

afterEach(() => {
  invalidateSystem();
  vi.restoreAllMocks();
});

describe("fetchSystem", () => {
  it("shares concurrent requests while allowing each caller to read the body", async () => {
    let resolve!: (response: Response) => void;
    const request = new Promise<Response>((done) => {
      resolve = done;
    });
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockReturnValue(request);
    const first = fetchSystem();
    const second = fetchSystem();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    resolve(new Response(JSON.stringify({ data: { site_title: "Life OS" } })));
    expect(await (await first).json()).toEqual(await (await second).json());
    await fetchSystem();
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("reuses a complete shell read for late hydration and refreshes after a write", async () => {
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => Response.json({ data: {} }));
    await (await fetchSystem()).json();
    expect(await (await fetchSystem({ reuse: true })).json()).toEqual({
      data: {},
    });
    expect(spy).toHaveBeenCalledTimes(1);
    invalidateSystem();
    await fetchSystem({ reuse: true });
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("does not reuse HTTP failures", async () => {
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ data: {} }));
    expect((await fetchSystem()).status).toBe(503);
    expect((await fetchSystem({ reuse: true })).status).toBe(200);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("retries after a failed request", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValueOnce(new Error("network error"))
      .mockResolvedValueOnce(new Response("{}"));
    await expect(fetchSystem()).rejects.toThrow("network error");
    await expect(fetchSystem()).resolves.toBeInstanceOf(Response);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });
});

describe("fetchSystem cache boundaries", () => {
  it("reuses a response just before its five-second expiry", async () => {
    vi.useFakeTimers();
    try {
      const spy = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValue(new Response("ok"));
      await fetchSystem();
      vi.advanceTimersByTime(4999);
      await fetchSystem({ reuse: true });
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("refreshes at the five-second expiry boundary", async () => {
    vi.useFakeTimers();
    try {
      const spy = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValue(new Response("ok"));
      await fetchSystem();
      vi.advanceTimersByTime(5000);
      await fetchSystem({ reuse: true });
      expect(spy).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("starts a fresh request after navigation even while the old one is pending", async () => {
    const originalPath = window.location.pathname;
    let resolve!: (response: Response) => void;
    const pending = new Promise<Response>((done) => {
      resolve = done;
    });
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockReturnValueOnce(pending)
      .mockResolvedValueOnce(new Response("new"));
    try {
      window.history.replaceState(null, "", "/first");
      const first = fetchSystem({ reuse: true });
      window.history.replaceState(null, "", "/second");
      expect(await (await fetchSystem({ reuse: true })).text()).toBe("new");
      resolve(new Response("old"));
      await first;
      expect(await (await fetchSystem({ reuse: true })).text()).toBe("new");
      expect(spy).toHaveBeenCalledTimes(2);
    } finally {
      window.history.replaceState(null, "", originalPath);
    }
  });

  it("does not let a stale failure invalidate a newer response", async () => {
    let reject!: (error: Error) => void;
    const pending = new Promise<Response>((_, fail) => {
      reject = fail;
    });
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockReturnValueOnce(pending)
      .mockResolvedValueOnce(new Response("new"));
    const first = fetchSystem();
    const failure = expect(first).rejects.toThrow("old failure");
    invalidateSystem();
    await fetchSystem();
    reject(new Error("old failure"));
    await failure;
    expect(await (await fetchSystem({ reuse: true })).text()).toBe("new");
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("shares an in-flight request even when reuse is disabled", async () => {
    let resolve!: (response: Response) => void;
    const pending = new Promise<Response>((done) => {
      resolve = done;
    });
    const spy = vi.spyOn(globalThis, "fetch").mockReturnValue(pending);
    const first = fetchSystem({ reuse: false });
    const second = fetchSystem({ reuse: false });
    resolve(new Response("shared"));
    expect(await (await first).text()).toBe("shared");
    expect(await (await second).text()).toBe("shared");
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
