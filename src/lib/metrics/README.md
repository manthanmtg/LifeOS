# Metrics Helpers (`src/lib/metrics`)

Shared analytics contract, action classifier, and server-side recording helpers backing the MongoDB `metrics` collection across browser tracking, API routes, and CLI dispatch.

See [Analytics Module README](../../modules/analytics/README.md#module-analytics-contract) for the full product-level analytics contract, stored-field exclusions, and reporting behavior.

## Overview

| File                | Runtime     | Role                                                                                                 |
| ------------------- | ----------- | ---------------------------------------------------------------------------------------------------- |
| `contract.ts`       | Isomorphic  | Shared schema version, visit helpers, event types, and browser normalization/sanitization utilities. |
| `content-action.ts` | Isomorphic  | Maps generic `create` / `update` content writes to fixed action names without retaining payloads.    |
| `server.ts`         | Server-only | Maps content types to owning module slugs and writes best-effort server/CLI analytics events.        |

`contract.ts` and `content-action.ts` have no server-only imports and are safe in client components. `server.ts` declares `import "server-only"` and depends on Next.js `after`, MongoDB, `moduleRegistry`, and `MetricEventSchema`.

## Data Flow

```mermaid
flowchart LR
  Browser["MetricsTracker / trackEvent"] -->|contract.ts| MetricsAPI["POST /api/metrics"]
  ContentAPI["/api/content & /api/content/[id]"] -->|contentAction + recordContentMutation| Server["recordOperation (server.ts)"]
  DedicatedAPI["Dedicated API routes"] -->|withModuleAnalytics / recordMutation| Server
  CLI["dispatchCliRequest (src/lib/cli/dispatch.ts)"] -->|recordOperation| Server
  MetricsAPI --> Collection[("MongoDB: metrics")]
  Server --> Collection
```

## Shared Contract (`contract.ts`)

- **`METRIC_VERSION`** — `1` (written to `schema_version` on automatic events; events without `source` represent legacy web events).
- **`VISITS`** — `["session_start", "page_view"] as const`.
- **`isVisit(action): boolean`** — returns `true` when `action` matches an entry in `VISITS`.
- **Types**:
  - `MetricEvent` — persisted/reported event shape (`_id`, optional `source: "browser" | "api" | "cli"`, optional `schema_version`, `path`, `module`, `action`, optional `label`/`value`/`metadata`/`referrer`/`session_id`/`is_admin`, `device_type`, `timestamp`).
  - `BrowserEvent` — client payload shape (`action`, optional `module`, `path`, `label`).
- **`interactionLabel(event): string | null`** — allows only `click` events on `module === "portfolio"` whose `label` matches `/^[a-z_-]{1,48}$/`; returns `null` otherwise.
- **`browserPath(raw): string | null`** — resolves against a dummy origin (`https://lifeos.invalid`) to reject external URLs, collapses repeated slashes, drops `/shared/*`, `/portfolio-preview/*`, and `/admin/cli/*` (after `decodeURIComponent`, case-insensitive), truncates `/admin/<module>/...` to `/admin/<module>`, and caps non-admin paths at 400 characters. Returns `null` on invalid or excluded input.
- **`browserModule(path): string`** — maps `/` and `/resume` to `"portfolio"`, extracts the module segment from `/admin/<slug>` or `/<slug>`, and falls back to `"core"` for empty segments, `"login"`, or slugs failing `/^[a-z0-9_-]{1,100}$/`.
- **`referrerOrigin(referrer?): string | null`** — keeps only `http:` / `https:` origins; returns `null` for missing, invalid, or non-HTTP(S) referrers.
- **`browserDevice(width): "mobile" | "tablet" | "desktop"`** — `< 768` is `"mobile"`, `< 1024` is `"tablet"`, otherwise `"desktop"`.

## Content Action Classification (`content-action.ts`)

`contentAction(type, verb, next, previous?)` inspects a content payload locally and returns only a fixed action string so no record values leave the handler:

| `type`         | Condition                                                             | Returned action                   |
| -------------- | --------------------------------------------------------------------- | --------------------------------- |
| `expense`      | `next.type === "income"`                                              | `create_income` / `edit_income`   |
| `expense`      | `next.type === "expense"`                                             | `create_expense` / `edit_expense` |
| `compass_task` | `previous` is an object and `next.status !== previous.status`         | `update_status`                   |
| `compass_task` | Existing checklist item `id` changed its `completed` value            | `toggle_checklist`                |
| Any other case | Missing/non-object payload, added/malformed checklist items, no match | `verb` (`"create"` / `"update"`)  |

For coalesced `compass_task` updates, a status transition takes priority over a checklist toggle.

## Server Recording (`server.ts`)

### `contentOwner(type: string)`

Resolves a `contentType` string to its owning slug in [`src/registry.ts`](../../registry.ts). Primary `moduleRegistry` content types register automatically. Additional secondary mappings are listed explicitly in `contentOwners`:

| Secondary `contentType`  | Owning module    |
| ------------------------ | ---------------- |
| `expense_space_entry`    | `expense-spaces` |
| `expense_space_document` | `expense-spaces` |
| `portfolio_resume`       | `portfolio`      |
| `fitness_bca`            | `fitness`        |
| `fitness_weigh_in`       | `fitness`        |
| `rain_entry`             | `rain-tracker`   |
| `bill_folder`            | `bills`          |
| `warranty_document`      | `warranty`       |
| `insurance_file`         | `insurance`      |
| `wishlist_item`          | `wishlist`       |

### Write & Instrumentation Helpers

- **`recordOperation(operation, db?)`** — builds a minimal metric document from a closed set of fields, validates it via `MetricEventSchema` in [`src/lib/schemas.ts`](../schemas.ts), and inserts into `metrics` with `{ timeoutMS: 500 }`. Ignores unregistered modules and `"analytics"` (prevents self-logging loops). For `source: "cli"`, formats action as `cli_${action.replaceAll("-", "_")}` and stores `{ resource, action, mode, status, duration_ms, error_code? }`. For `source: "api"`, stores `{ resource }`. Both record synthetic paths (`/${source}/${resource}/${action}`) and `is_admin: true`. Failures log a warning via `console.warn` and never throw.
- **`recordMutation(module, action, resource = module)`** — queues `recordOperation({ source: "api", module, resource, action })` via Next.js `after()`. Swallows errors when no Next.js request context exists (e.g., direct handler calls in tests).
- **`recordContentMutation(type, action)`** — looks up `contentOwner(type)` and forwards to `recordMutation(owner, action, type)` if found.
- **`withModuleAnalytics(module, action, handler)`** — wraps an API route handler and calls `recordMutation(module, action)` only when `response.ok` is `true`.

## Key Consumers

| Consumer                                                                                       | Uses                                                                  |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| [`src/app/api/metrics/route.ts`](../../app/api/metrics/route.ts)                               | `METRIC_VERSION`, `browserPath`, `interactionLabel`, `referrerOrigin` |
| [`src/app/api/content/route.ts`](../../app/api/content/route.ts)                               | `contentAction`, `recordContentMutation`                              |
| [`src/app/api/content/[id]/route.ts`](../../app/api/content/%5Bid%5D/route.ts)                 | `contentAction`, `recordContentMutation`                              |
| [`src/lib/cli/dispatch.ts`](../cli/dispatch.ts)                                                | `recordOperation`                                                     |
| [`src/components/analytics/MetricsTracker.tsx`](../../components/analytics/MetricsTracker.tsx) | `browserDevice`, `browserModule`, `browserPath`                       |
| [`src/modules/analytics/analytics.ts`](../../modules/analytics/analytics.ts)                   | `isVisit`, `type MetricEvent`                                         |
| Dedicated write routes under `src/app/api/*`                                                   | `withModuleAnalytics`, `recordMutation`                               |

## Usage Examples

### Wrap a dedicated write route handler

```ts
import { withModuleAnalytics } from "@/lib/metrics/server";

async function handlePost(req: Request) {
  // ...validate and write
  return Response.json({ ok: true }, { status: 201 });
}

export const POST = withModuleAnalytics("bills", "create_folder", handlePost);
```

### Record a conditional batch write

```ts
import { recordMutation } from "@/lib/metrics/server";

if (createdCount > 0) {
  recordMutation("expenses", "auto_post");
}
```

### Classify and record a generic content mutation

```ts
import { contentAction } from "@/lib/metrics/content-action";
import { recordContentMutation } from "@/lib/metrics/server";

const action = contentAction(moduleType, "update", nextPayload, prevPayload);
recordContentMutation(moduleType, action);
```

## Tests

The test suite enforces both unit behavior and repository-wide analytics contracts:

- `src/lib/metrics/__tests__/content-action.test.ts` — expense and `compass_task` action classification edge cases.
- `src/lib/metrics/__tests__/contract.test.ts` — registry/schema ownership parity, route handler opt-in audit (excluding diagnostic `ai-usage/debug/route.ts`), non-retention of payloads, and CLI catalog validation.

```bash
NODE_ENV=test pnpm vitest run src/lib/metrics
```
