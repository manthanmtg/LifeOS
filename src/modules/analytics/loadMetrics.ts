import type { MetricEvent } from "./analytics";

export async function loadMetrics(
  days: number,
  now: Date,
  signal: AbortSignal,
) {
  const start = new Date(now);
  start.setDate(start.getDate() - days * 2 + 1);
  start.setHours(0, 0, 0, 0);
  const params = new URLSearchParams({
    from: start.toISOString(),
    until: now.toISOString(),
  });
  const events: MetricEvent[] = [];
  while (true) {
    const response = await fetch(`/api/metrics?${params}`, {
      signal,
      cache: "no-store",
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new Error(body?.error || "Could not load analytics.");
    }
    const body = await response.json();
    if (!Array.isArray(body.data))
      throw new Error("Incomplete analytics response.");
    events.push(...body.data);
    if (response.headers?.get("X-Metrics-More") !== "1") return events;
    const last = events.at(-1);
    if (!last?._id || last._id === params.get("id"))
      throw new Error("Incomplete analytics page.");
    params.set("before", last.timestamp);
    params.set("id", last._id);
  }
}
