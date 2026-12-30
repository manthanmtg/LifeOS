import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchWidgetSummary } from "../fetch-widget-summary";

afterEach(() => vi.restoreAllMocks());

describe("fetchWidgetSummary", () => {
  it("batches concurrent summaries and preserves their responses", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          data: [
            { status: 200, body: { data: { count: 1 } } },
            { status: 400, body: { error: "bad input" } },
          ],
        }),
      ),
    );
    const [first, second] = await Promise.all([
      fetchWidgetSummary("/api/widgets/summary?module_type=todo"),
      fetchWidgetSummary(
        "/api/widgets/summary?module_type=expense&currency=INR",
      ),
    ]);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const url = new URL(String(fetchSpy.mock.calls[0][0]), "http://localhost");
    expect(url.searchParams.getAll("batch")).toEqual([
      "module_type=todo",
      "module_type=expense&currency=INR",
    ]);
    expect(await first.json()).toEqual({ data: { count: 1 } });
    expect(second.status).toBe(400);
  });

  it("falls back to individual requests if the batch fails", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValue(new Response("{}"));
    const responses = await Promise.all([
      fetchWidgetSummary("/api/widgets/summary?module_type=todo"),
      fetchWidgetSummary("/api/widgets/summary?module_type=idea"),
    ]);
    expect(responses).toHaveLength(2);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it("does not send requests already aborted", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const controller = new AbortController();
    controller.abort();
    await expect(
      fetchWidgetSummary("/api/widgets/summary?module_type=todo", {
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("fetchWidgetSummary edge cases", () => {
  it("forwards a single request and its options unchanged", async () => {
    const response = new Response("single");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(response);
    const init = { headers: { "X-Test": "value" } };
    await expect(
      fetchWidgetSummary("/summary?module=todo", init),
    ).resolves.toBe(response);
    expect(fetchSpy).toHaveBeenCalledWith("/summary?module=todo", init);
  });

  it("drops requests aborted while waiting for the batch", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("ok"));
    const controller = new AbortController();
    const aborted = fetchWidgetSummary("/summary?module=todo", {
      signal: controller.signal,
    });
    const rejection = expect(aborted).rejects.toMatchObject({
      name: "AbortError",
    });
    const active = fetchWidgetSummary("/summary?module=idea");
    controller.abort();
    await rejection;
    await active;
    expect(fetchSpy).toHaveBeenCalledOnce();
    expect(fetchSpy).toHaveBeenCalledWith("/summary?module=idea", undefined);
  });

  it("falls back when the batch response has the wrong number of results", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [] })))
      .mockImplementation(async () => new Response("individual"));
    const responses = await Promise.all([
      fetchWidgetSummary("/summary?module=todo"),
      fetchWidgetSummary("/summary?module=idea"),
    ]);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    expect(await responses[0].text()).toBe("individual");
    expect(await responses[1].text()).toBe("individual");
  });

  it("falls back when the batch returns an HTTP error", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("unavailable", { status: 503 }))
      .mockResolvedValue(new Response("ok"));
    await Promise.all([
      fetchWidgetSummary("/summary?module=todo"),
      fetchWidgetSummary("/summary?module=idea"),
    ]);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it("propagates failures from an individual request", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    await expect(fetchWidgetSummary("/summary?module=todo")).rejects.toThrow(
      "offline",
    );
  });
});

describe("fetchWidgetSummary time zones", () => {
  it.each(["trip", "health_profile", "recurring_expense"])(
    "adds the local time zone for %s summaries",
    async (moduleType) => {
      const fetchSpy = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValue(new Response("ok"));
      const request = fetchWidgetSummary(`/summary?module_type=${moduleType}`);
      await request;
      const url = new URL(
        String(fetchSpy.mock.calls[0][0]),
        "http://localhost",
      );
      expect(url.searchParams.get("zone")).toBe(
        Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      );
    },
  );

  it("preserves an explicitly supplied time zone", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("ok"));
    await fetchWidgetSummary(
      "/summary?module_type=trip&zone=Pacific%2FAuckland",
    );
    expect(fetchSpy).toHaveBeenCalledWith(
      "/summary?module_type=trip&zone=Pacific%2FAuckland",
      undefined,
    );
  });

  it("does not add a time zone to unrelated module types", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("ok"));
    await fetchWidgetSummary("/summary?module_type=todo");
    expect(fetchSpy).toHaveBeenCalledWith(
      "/summary?module_type=todo",
      undefined,
    );
  });
});
