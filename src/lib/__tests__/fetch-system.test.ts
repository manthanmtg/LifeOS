import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchSystem } from "../fetch-system";

afterEach(() => vi.restoreAllMocks());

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
