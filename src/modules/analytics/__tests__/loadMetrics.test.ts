import { describe, it, expect, vi, afterEach } from "vitest";
import { loadMetrics } from "../loadMetrics";

const now = new Date(2026, 11, 22, 12);
const first = { _id: "b", timestamp: now.toISOString() };
const second = { ...first, _id: "a" };
function page(data: (typeof first)[], more = false) {
  return Response.json(
    { data },
    { headers: more ? { "X-Metrics-More": "1" } : {} },
  );
}
describe("Dashboard paging", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("keeps the time range fixed and follows both cursor fields", async () => {
    const fetchPage = vi
      .fn()
      .mockResolvedValueOnce(page([first], true))
      .mockResolvedValueOnce(page([second]));
    vi.stubGlobal("fetch", fetchPage);
    const events = await loadMetrics(7, now, new AbortController().signal);
    expect(events).toEqual([first, second]);
    const query = new URL(fetchPage.mock.calls[1][0], "http://localhost")
      .searchParams;
    expect(query.get("from")).toBe(new Date(2026, 11, 9).toISOString());
    expect(query.get("until")).toBe(now.toISOString());
    expect(query.get("before")).toBe(first.timestamp);
    expect(query.get("id")).toBe(first._id);
  });
  it("reports a useful error when the server returns a non-JSON failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("Unavailable", { status: 503 })),
    );
    await expect(
      loadMetrics(7, now, new AbortController().signal),
    ).rejects.toThrow("Could not load analytics.");
  });
  it("rejects partial results if a later page fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(page([first], true))
        .mockResolvedValueOnce(
          Response.json({ error: "Unavailable" }, { status: 503 }),
        ),
    );
    await expect(
      loadMetrics(7, now, new AbortController().signal),
    ).rejects.toThrow("Unavailable");
  });
  it("rejects a pagination cursor cycle instead of fetching indefinitely", async () => {
    const fetchPage = vi
      .fn()
      .mockResolvedValueOnce(page([first], true))
      .mockResolvedValueOnce(page([second], true))
      .mockResolvedValueOnce(page([first], true));
    vi.stubGlobal("fetch", fetchPage);
    await expect(
      loadMetrics(7, now, new AbortController().signal),
    ).rejects.toThrow("Incomplete analytics page.");
    expect(fetchPage).toHaveBeenCalledTimes(3);
  });
});
