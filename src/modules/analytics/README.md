# Analytics Module

## Overview

The Analytics module provides LifeOS behavior observability for both public and admin routes. It captures page views, action events, session duration, device mix, referrer intelligence, and module-level engagement. The admin dashboard gives a live summary of activity patterns and trend insights.

Registration is defined in `src/registry.ts`:

- Registry slug: `analytics`
- Module type: `metric`
- Default visibility: `false`
- Admin route: `/admin/analytics`

The module does not expose a public module view.

## Data Schema

Analytics events are stored in MongoDB in the shared `metrics` collection and validated with `MetricEventSchema` in `src/lib/schemas.ts`.

| Field         | Type                      | Notes                                                                                            |
| ------------- | ------------------------- | ------------------------------------------------------------------------------------------------ |
| `path`        | `string`                  | Full request path used for event context, defaulting to `/`.                                     |
| `module`      | `string`                  | Route module label, e.g. `blog`, `analytics`, `core`, etc.                                       |
| `action`      | `string`                  | Event type such as `page_view`, `session_start`, `session_end`, or module-specific action names. |
| `label`       | `string \| null`          | Optional free-text event label; commonly mirrors `pathname`.                                     |
| `value`       | `number \| null`          | Optional numeric value, used for `session_end` duration in milliseconds.                         |
| `metadata`    | `Record<string, unknown>` | Optional structured metadata bag.                                                                |
| `referrer`    | `string \| null`          | Referrer URL when available.                                                                     |
| `device_type` | `enum`                    | One of `mobile`, `tablet`, `desktop`, or `unknown`.                                              |
| `is_admin`    | `boolean`                 | Client-supplied hint; server recalculates to prevent spoofing.                                   |
| `_id`         | `ObjectId`                | Internal document identifier.                                                                    |
| `timestamp`   | `ISO datetime`            | Server-generated ingest time.                                                                    |
| `session_id`  | `string`                  | Deterministic server-generated 12-char SHA-256 digest for the request day and device context.    |

The API may store additional fields that are derived server-side (`is_admin`, `session_id`, `timestamp`).

## Admin Dashboard Features

`src/modules/analytics/AdminView.tsx` includes:

- Loading state and admin-facing skeleton rendering via `AdminModuleSkeleton`, plus an error banner (`role="alert"`) when fetching fails.
- Metric cards for total events, unique sessions, average session duration, active modules, and today-vs-yesterday trend.
- Lazily loaded (`next/dynamic`, `ssr: false`) engagement trend (`TrendChart.tsx`) and public-vs-admin daily stacked area (`TrafficSplitChart.tsx`) charts, reusing a memoized `Intl.DateTimeFormat` formatter for day labels.
- Module leaderboard and device split chart.
- Live event feed with action/module/path details.
- Action intelligence list by module/action pair.
- Hourly activity heatmap and referrer intelligence.
- Responsive filter controls (collapsed behind a mobile `Filters` toggle using `aria-expanded` / `aria-controls="analytics-filters"` on small viewports):
  - module filter (`all` or any observed module sorted by event count; preserves the active selection),
  - traffic source (`all`, `admin`, `public`),
  - metric type (`views`, `actions`, `all` — labeled `Visitation`, `Actions`, `Combined`),
  - date range (`7D`, `30D`, `90D`), with stale-response suppression via a `requestId` ref.

The admin dashboard fetches events through:

```ts
await fetch(`/api/metrics?days=${dateRange}`);
```

## Widget Summary

`src/modules/analytics/Widget.tsx` follows the widget contract and uses `fetchWidgetSummary` with an `AbortController` signal to call:

```ts
/api/widgets/summary?module_type=analytics
```

The API compares the current UTC day through now against the same elapsed window 24 hours earlier (UTC) and returns:

```ts
interface AnalyticsSummary {
  todayCount: number;
  yesterdayCount: number;
}
```

`AnalyticsWidget` renders `todayCount` plus a UTC same-window trend highlight comparing yesterday, an empty state when both counts are `0` (`No recent engagement`), and a warning fallback state (`analytics summary unavailable`) if the summary request fails.

## Tracking Pipeline

- `src/components/analytics/MetricsTracker.tsx` tracks route entry (`page_view`, `session_start`) and unload (`session_end`) events.
- `src/lib/analytics.ts` (`trackEvent`) provides a client-side, fire-and-forget `POST /api/metrics` utility for custom actions. It does not report delivery failures to callers.
- `POST /api/metrics` validates payloads and stores event documents in `metrics`.
- `GET /api/metrics?days=<1..365>` returns up to 10,000 recent raw metrics, newest first, for admin analysis. The range defaults to 30 days and is clamped to 1–365 days. A database read failure returns an empty successful result.

### Common event payload examples

Import the client-side helper before recording an event:

```ts
import { trackEvent } from "@/lib/analytics";
```

```ts
await trackEvent({
  module: "blog",
  action: "page_view",
  label: "/blog",
  path: "/blog",
  is_admin: false,
});
```

```ts
await trackEvent({
  module: "analytics",
  action: "button_click",
  label: "refresh-analytics",
  path: "/admin/analytics",
  value: 1,
  metadata: { source: "widget", target: "analytics-refresh" },
});
```

```ts
await fetch("/api/metrics", {
  method: "GET",
});
```
