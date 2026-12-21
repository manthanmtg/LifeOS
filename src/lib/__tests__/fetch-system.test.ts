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
