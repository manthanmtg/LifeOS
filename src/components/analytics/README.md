# Analytics Components

Client-side browser telemetry component mounted by the root layout. It records normalized page visits and session duration without rendering UI or blocking navigation.

## Files

| File                                                                                 | Role                                                                                                     |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| [`MetricsTracker.tsx`](./MetricsTracker.tsx)                                         | Route-change visit tracker and `pagehide` session-end beacon sender                                      |
| [`__tests__/MetricsTracker.test.tsx`](./__tests__/MetricsTracker.test.tsx)           | Verifies `session_start`, `page_view`, Strict Mode safety, core route mapping, and `/shared/*` exclusion |
| [`__tests__/MetricsTracker.lazy.test.tsx`](./__tests__/MetricsTracker.lazy.test.tsx) | Verifies `@/lib/analytics` is imported lazily only when a tracked visit fires                            |

## How `MetricsTracker` Works

```mermaid
flowchart LR
  Route["usePathname()"] --> Normalize["browserPath()"]
  Normalize -->|null| Skip["Clear timer & skip"]
  Normalize -->|path| Reserve["Set started.current if first"]
  Reserve --> Lazy["dynamic import('@/lib/analytics')"]
  Lazy --> Track["trackEvent({ module, action, path })"]
  PageHide["window 'pagehide'"] --> End["sendBeacon / keepalive fetch('/api/metrics')"]
```

- **Visit lifecycle**: On each pathname change, `browserPath(pathname)` normalizes the path and filters out excluded routes (for example `/shared/*`, `/portfolio-preview`, and `/admin/cli/*`). Duplicate consecutive normalized paths are ignored via a ref.
- **Strict Mode safety**: `started.current` is assigned synchronously before importing `@/lib/analytics`, so React Strict Mode effect replays do not double-count `session_start`.
- **Event actions**:
  - First tracked visit sends `action: "session_start"`.
  - Subsequent tracked route changes send `action: "page_view"`.
  - Both pass `module: browserModule(path)` and the normalized `path` to `trackEvent()`.
- **Lazy loading**: `@/lib/analytics` is loaded via `import("@/lib/analytics")` only when a tracked route is visited.
- **Session end**: On non-persisted `pagehide` events (`!event.persisted`), the component posts `{ module: "core", action: "session_end", value, path, device_type }` to `/api/metrics`, where `value` is elapsed milliseconds since `started.current` and `device_type` comes from `browserDevice(window.innerWidth)`. It prefers `navigator.sendBeacon()` and falls back to `fetch(..., { method: "POST", keepalive: true })`. Errors are caught and ignored so telemetry never interferes with navigation.

## Usage

Mounted once in [`src/app/layout.tsx`](../../app/layout.tsx) inside a `Suspense` boundary:

```tsx
import { Suspense } from "react";
import MetricsTracker from "@/components/analytics/MetricsTracker";

<Suspense fallback={null}>
  <MetricsTracker />
</Suspense>;
```

## Related Contracts

- Path, module, and device normalization rules live in [`src/lib/metrics/contract.ts`](../../lib/metrics/contract.ts).
- Shared browser event dispatch lives in [`src/lib/analytics.ts`](../../lib/analytics.ts).
- Server-side collection and the broader analytics contract are documented in [`src/lib/metrics/README.md`](../../lib/metrics/README.md) and [`src/modules/analytics/README.md`](../../modules/analytics/README.md).

## Verification

```bash
pnpm test src/components/analytics
```
