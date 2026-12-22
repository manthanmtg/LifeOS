import { isVisit, type MetricEvent } from "@/lib/metrics/contract";
export type { MetricEvent } from "@/lib/metrics/contract";
export function isBrowser(event: MetricEvent) {
  return !event.source || event.source === "browser";
}
export function operationName(event: MetricEvent) {
  if (event.source === "cli")
    return `${event.metadata?.resource ?? event.module} · ${event.metadata?.action ?? event.action}`;
  return `${readableName(event.module)} · ${readableName(event.action)}`;
}
export function getDeviceData(metrics: Pick<MetricEvent, "device_type">[]) {
  const deviceCounts = metrics.reduce(
    (counts, metric) => {
      if (
        metric.device_type === "desktop" ||
        metric.device_type === "mobile" ||
        metric.device_type === "tablet"
      ) {
        counts[metric.device_type]++;
      }
      return counts;
    },
    { desktop: 0, mobile: 0, tablet: 0 },
  );

  return [
    { name: "Desktop", value: deviceCounts.desktop },
    { name: "Mobile", value: deviceCounts.mobile },
    { name: "Tablet", value: deviceCounts.tablet },
  ].filter((device) => device.value > 0);
}

function averageSeconds(metrics: Pick<MetricEvent, "action" | "value">[]) {
  const sessionEndEvents = metrics.filter(
    (metric) => metric.action === "session_end" && metric.value,
  );
  const avgSessionMs =
    sessionEndEvents.length > 0
      ? sessionEndEvents.reduce((sum, event) => sum + (event.value || 0), 0) /
        sessionEndEvents.length
      : 0;
  const avgSessionSec = Math.round(avgSessionMs / 1000);

  return avgSessionSec > 0 ? avgSessionSec : null;
}

export function getAverageSessionFormatted(
  metrics: Pick<MetricEvent, "action" | "value">[],
) {
  return formatMeasure("duration", averageSeconds(metrics));
}

export type Audience = "all" | "admin" | "public" | "cli";
export type EventType = "all" | "views" | "actions" | "read" | "write";
export type Measure =
  | "visits"
  | "actions"
  | "cliWrites"
  | "events"
  | "sessions"
  | "duration"
  | "modules"
  | "failures"
  | "latency";

export function readableName(name: string) {
  return name
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\b(Ai|Emi|Cli)\b/g, (s) => s.toUpperCase());
}

export function rank(metrics: MetricEvent[], key: (m: MetricEvent) => string) {
  const counts = new Map<string, number>();
  for (const metric of metrics) {
    const name = key(metric);
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return Array.from(counts, ([name, count]) => ({ name, count })).sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name),
  );
}

export function byEventType(metrics: MetricEvent[], type: EventType) {
  if (type === "all") return metrics;
  if (type === "read" || type === "write")
    return metrics.filter((m) => m.metadata?.mode === type);
  return metrics.filter((m) =>
    type === "views"
      ? isVisit(m.action)
      : !isVisit(m.action) && m.action !== "session_end",
  );
}

function audienceOf(event: MetricEvent) {
  if (event.source === "cli") return "cli";
  return event.is_admin ? "admin" : "public";
}

function domainOf({ referrer }: MetricEvent) {
  if (!referrer || referrer === "null") return "";
  try {
    return new URL(referrer).hostname.replace(/^www\./, "");
  } catch {
    return referrer.slice(0, 40);
  }
}

function channelOf(event: MetricEvent) {
  const domain = domainOf(event);
  if (!domain) return "Direct";
  if (/(^|\.)(google|bing|duckduckgo|yahoo)\./i.test(domain)) return "Search";
  if (
    /(^|\.)(twitter|x|facebook|linkedin|reddit|instagram)\.com$/i.test(domain)
  )
    return "Social";
  return "Other";
}

function summarize(events: MetricEvent[]) {
  const cli = events.filter((e) => e.source === "cli");
  const times = cli
    .map((e) => e.metadata?.duration_ms)
    .filter((n): n is number => typeof n === "number" && Number.isFinite(n));
  const browser = events.filter(isBrowser);
  return {
    events: events.length,
    visits: browser.filter((m) => isVisit(m.action)).length,
    actions: byEventType(events, "actions").length,
    cliWrites: cli.filter((m) => m.metadata?.mode === "write").length,
    failures: cli.filter((e) => Number(e.metadata?.status) >= 400).length,
    latency: times.length
      ? Math.round(times.reduce((a, b) => a + b, 0) / times.length)
      : null,
    sessions: new Set(browser.map((m) => m.session_id).filter(Boolean)).size,
    duration: averageSeconds(browser),
    modules: new Set(events.map((m) => m.module).filter(Boolean)).size,
  };
}

export function formatMeasure(measure: Measure, value: number | null) {
  if (value == null) return "—";
  if (measure === "latency") return `${value.toLocaleString()} ms`;
  if (measure !== "duration") return value.toLocaleString();
  return value >= 60
    ? `${Math.floor(value / 60)}m ${value % 60}s`
    : `${value}s`;
}

const dayLabel = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
});

// Use calendar days in the same timezone as the hourly grid and event log.
// End both periods at the same local time so today compares fairly.
export function buildReport(
  metrics: MetricEvent[],
  nowMs: number,
  days: number,
  audience: Audience,
  module: string,
) {
  const today = new Date(nowMs);
  today.setHours(0, 0, 0, 0);
  const start = new Date(today);
  start.setDate(start.getDate() - days + 1);
  const yesterday = new Date(nowMs);
  yesterday.setDate(yesterday.getDate() - 1);
  const buckets = Array.from({ length: days }, (_, index) => {
    const day = new Date(start);
    day.setDate(day.getDate() + index);
    return {
      date: day.getTime(),
      displayDate: dayLabel.format(day),
      all: [] as MetricEvent[],
      admin: [] as MetricEvent[],
      public: [] as MetricEvent[],
      cli: [] as MetricEvent[],
    };
  });
  const byDate = new Map(buckets.map((b) => [b.date, b]));
  const heatmap = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  const events: MetricEvent[] = [];
  const allModules: MetricEvent[] = [];
  let yesterdayCount = 0;
  for (const event of metrics) {
    const time = new Date(event.timestamp);
    if (time.getTime() > nowMs) continue;
    const day = new Date(time).setHours(0, 0, 0, 0);
    const bucket = byDate.get(day);
    if (!bucket) continue;
    const source = audienceOf(event);
    if (audience !== "all" && audience !== source) continue;
    allModules.push(event);
    if (module !== "all" && event.module !== module) continue;
    events.push(event);
    bucket.all.push(event);
    bucket[source].push(event);
    heatmap[time.getDay()][time.getHours()]++;
    if (bucket === buckets[days - 2] && time <= yesterday) yesterdayCount++;
  }
  const daily = buckets.map((b) => ({
    date: b.date,
    displayDate: b.displayDate,
    all: summarize(b.all),
    admin: summarize(b.admin),
    public: summarize(b.public),
    cli: summarize(b.cli),
  }));
  const browser = events.filter(isBrowser);
  const visits = browser.filter((m) => isVisit(m.action));
  const commands = events.filter((e) => e.source === "cli");
  const actions = byEventType(events, "actions");
  const writes = events.filter((e) => e.source === "api");
  return {
    visits,
    browser,
    commands,
    writes,
    operations: rank(commands, operationName),
    errors: rank(commands, (m) => String(m.metadata?.error_code ?? "")),
    events,
    allModules,
    daily,
    heatmap,
    yesterdayCount,
    summary: summarize(events),
    devices: getDeviceData(browser),
    pages: rank(visits, (m) => m.path),
    actionCount: actions.length,
    actions: rank(actions, operationName),
    channels: rank(visits, channelOf),
    domains: rank(visits, domainOf),
  };
}
export type Report = ReturnType<typeof buildReport>;

export function comparisonTime(now: number, days: number) {
  const end = new Date(now);
  end.setDate(end.getDate() - days);
  return end.getTime();
}

export function dailyCsv(daily: Report["daily"]) {
  const header =
    "date,events,browser_sessions,avg_session_seconds,active_modules,admin_events,public_events,cli_calls,cli_failures,avg_cli_latency_ms,visits,actions,cli_writes";
  const rows = daily.map(({ date, all, admin, public: visitors, cli }) => {
    const day = new Date(date);
    const local = [
      day.getFullYear(),
      String(day.getMonth() + 1).padStart(2, "0"),
      String(day.getDate()).padStart(2, "0"),
    ].join("-");
    return [
      local,
      all.events,
      all.sessions,
      all.duration,
      all.modules,
      admin.events,
      visitors.events,
      cli.events,
      cli.failures,
      cli.latency,
      all.visits,
      all.actions,
      cli.cliWrites,
    ].join(",");
  });
  return [header, ...rows].join("\r\n");
}
