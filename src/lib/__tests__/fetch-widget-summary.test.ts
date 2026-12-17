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
