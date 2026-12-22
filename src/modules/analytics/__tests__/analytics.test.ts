import { describe, expect, it } from "vitest";
import {
  comparisonTime,
  dailyCsv,
  buildReport,
  byEventType,
  type MetricEvent,
} from "../analytics";

const now = new Date(2026, 11, 22, 12).getTime();
function event(
  day: number,
  hour: number,
  fields: Partial<MetricEvent> = {},
): MetricEvent {
  return {
    _id: `${day}-${hour}`,
    timestamp: new Date(2026, 11, day, hour).toISOString(),
    action: "page_view",
    module: "blog",
    path: "/blog",
    session_id: "reader",
    device_type: "desktop",
    is_admin: false,
    ...fields,
  };
}

describe("Analytics report", () => {
  it("cuts off the previous period at the same local time and exports local daily aggregates only", () => {
    const prior = buildReport(
      [event(15, 13), event(15, 12), event(9, 0), event(8, 23)],
      comparisonTime(now, 7),
      7,
      "all",
      "all",
    );
    expect(prior.summary.events).toBe(2);
    const csv = dailyCsv(prior.daily);
    expect(csv.split("\r\n")).toHaveLength(8);
    expect(csv).toContain("2026-12-15,1,1,,1,0,1,0,0,");
    expect(csv).not.toContain("reader");
  });
  it("keeps CLI operations and admin mutations out of browser-only measures", () => {
    const events = [
      event(22, 10, {
        source: "cli",
        action: "cli_list",
        metadata: { duration_ms: 120, status: 200, mode: "read" },
      }),
      event(22, 10, {
        source: "cli",
        action: "cli_create",
        metadata: {
          duration_ms: 40,
          status: 422,
          mode: "write",
          error_code: "INVALID_INPUT",
        },
      }),
      event(22, 9, { source: "api", action: "create", is_admin: true }),
      event(22, 8),
    ];
    const report = buildReport(events, now, 7, "all", "blog");
    expect(report.daily.at(-1)?.cli).toMatchObject({
      events: 2,
      failures: 1,
      cliWrites: 1,
      actions: 2,
      visits: 0,
      latency: 80,
      sessions: 0,
    });
    expect(report.daily.at(-1)?.admin.events).toBe(1);
    expect(report.pages).toEqual([{ name: "/blog", count: 1 }]);
    expect(report.devices).toEqual([{ name: "Desktop", value: 1 }]);
    expect(report.channels).toEqual([{ name: "Direct", count: 1 }]);
    const cli = buildReport(events, now, 7, "cli", "all");
    expect(cli.events).toHaveLength(2);
    expect(cli.errors).toEqual([{ name: "INVALID_INPUT", count: 1 }]);
    expect(byEventType(cli.events, "write")).toHaveLength(1);
  });

  it("uses the same local days for totals, chart, heatmap and the elapsed time comparison", () => {
    const report = buildReport(
      [event(22, 0), event(21, 18), event(21, 11), event(16, 0), event(15, 23)],
      now,
      7,
      "all",
      "all",
    );
    expect(report.summary.events).toBe(4);
    expect(report.daily.map((day) => day.all.events)).toEqual([
      1, 0, 0, 0, 0, 2, 1,
    ]);
    expect(report.yesterdayCount).toBe(1);
    expect(report.heatmap[new Date(now).getDay()][0]).toBe(1);
  });
  it("applies the module to both traffic series while keeping other modules available for comparison", () => {
    const events = [
      event(22, 11, { module: "notes", is_admin: true }),
      event(22, 10, { is_admin: true, session_id: "admin" }),
      event(22, 9, { action: "session_end", value: 61000 }),
      event(22, 8),
    ];
    const report = buildReport(events, now, 7, "all", "blog");
    expect(report.allModules).toHaveLength(4);
    expect(report.summary).toEqual({
      failures: 0,
      latency: null,
      events: 3,
      visits: 2,
      actions: 0,
      cliWrites: 0,
      sessions: 2,
      modules: 1,
      duration: 61,
    });
    expect(report.daily.at(-1)?.public.events).toBe(2);
    expect(report.daily.at(-1)?.admin.events).toBe(1);
    expect(report.daily.at(-1)?.admin.duration).toBeNull();
    expect(
      buildReport(events, now, 7, "public", "blog").allModules,
    ).toHaveLength(2);
    expect(byEventType(events, "views")).toHaveLength(3);
    expect(byEventType(events, "actions")).toEqual([]);
  });
});
