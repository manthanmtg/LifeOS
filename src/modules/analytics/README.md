# Analytics

Open `/admin/analytics` to inspect module usage. The report reads the MongoDB `metrics` collection through the authenticated `GET /api/metrics?from=…&until=…` endpoint. The dashboard widget uses `GET /api/widgets/summary?module_type=analytics`.

## Module analytics contract

Automatic events use `schema_version: 1`. See `src/lib/metrics/contract.ts` for shared definitions, `src/lib/metrics/server.ts` for operation recording, and `MetricEventSchema` in `src/lib/schemas.ts` for payload validation. Only the server assigns the source, timestamp, and admin flag. Each operation has one owner.

| Source    | Where to integrate                     | Counting unit                                                                                                                                                                      |
| --------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `browser` | `MetricsTracker` in the root layout    | One visit per tracked pathname change. The first is a `session_start`, later ones are `page_view`.                                                                                 |
| `browser` | `trackEvent` from `@/lib/analytics`    | One explicit UI interaction with no corresponding server mutation, such as a portfolio link click.                                                                                 |
| `api`     | `/api/content` and `/api/content/[id]` | One successful create, update, or delete. PUT and PATCH both count as updates. The classifier preserves expense and income actions, Compass status changes, and checklist toggles. |
| `api`     | Dedicated module route                 | One successful operation per request. A batch counts once.                                                                                                                         |
| `cli`     | `dispatchCliRequest`                   | One authenticated call to an available module action, including errors after catalog resolution. Pagination and retries count separately.                                          |

### Adding a module or action

1. Use the exact `src/registry.ts` slug. The primary `contentType` maps automatically. Add any secondary schema keys to `contentOwners` in `src/lib/metrics/server.ts`. The registry slug owns the count and `metadata.resource` identifies the content type or dedicated module.
2. Use the existing page tracker and generic content routes where possible. Do not also emit a browser save event. A successful backend mutation is the point at which the write counts.
3. Wrap dedicated module mutations at the route export. Use fixed, lowercase action names and give related resources distinct actions. A handler returning 2xx for a skipped or partially successful batch should instead call `recordMutation` once inside its successful branch. See Expenses auto-post and AI Usage sync.
4. Register CLI actions with their catalog owner, mode, and handler. Child resources roll up to their owner. The dispatcher instruments every available catalog action automatically. Keep instrumentation out of adapters and the Python client.
5. For an interaction with no write, call `void trackEvent({ module: "blog", action: "copy_link" })` at the interaction. Keep event names stable. Never put record values, identifiers, credentials, free text, searches, URLs or files in action names or labels.
6. Run `pnpm test src/lib/metrics src/components/analytics src/app/api/metrics src/modules/analytics src/lib/cli`. Add a success and failure case for a new route. The contract suite checks registry and schema ownership, module mutation exports, and CLI catalog coverage. Document any new exclusion in the contract test.

A dedicated route that already returns the appropriate status can export its existing handler like this.

```ts
import { withModuleAnalytics } from "@/lib/metrics/server";

export const POST = withModuleAnalytics("bills", "create_folder", handlePost);
```

### Stored fields and exclusions

- All automatic events have `module`, `action`, `path`, `timestamp` (UTC ISO), `source`, `schema_version`, `is_admin`, `device_type` and `metadata`. Server operations use synthetic paths made from fixed resource and action names, device `unknown`, and no session ID.
- Browser visits use a pathname without queries or fragments. Admin paths stop at the module. Public home and resume belong to Portfolio. The shell and login belong to Core. Shared readers, portfolio preview, and CLI sign-in pages are excluded. Only the referrer origin is kept. Browser metadata is discarded. Portfolio clicks can use a short section label.
- A browser `session_id` is a daily digest of the forwarded address and user agent. It approximates sessions and can merge browsers. `session_end` records elapsed milliseconds on non-persisted page hide under Core. Beacons can be lost. The value covers a document lifetime, including idle time, and cannot measure time spent in individual modules.
- CLI actions use `cli_` plus the catalog action with underscores. Metadata includes resource, original action, mode, HTTP status, duration in milliseconds, and an optional error code. Requests carry no analytics fields. CLI metrics contain no token names, credentials, record IDs, arguments, bodies, raw errors, or response data.
- Local-only commands, discovery, login, rejected authentication, unknown or unavailable actions, and Analytics resource operations are excluded. Reading or manually maintaining analytics cannot generate a loop. TUI and automation calls through the same dispatcher count as CLI calls. Browser reads, provider diagnostics, backups, and system settings are outside module write tracking.
- The web collector schedules successful writes with Next.js `after`. CLI inserts use a 500 ms database timeout. Collection is best effort. An analytics failure must never retry or fail the original operation. Use a separate audit log for guarantees of delivery.
- Existing rows and manually entered metrics without a source use the legacy browser interpretation. No historical rows are changed. Automatic CLI counts begin at deployment.

### Reading the report

**All traffic** combines all events. **Admin** covers authenticated browser activity and admin writes. **Public** covers unauthenticated browser activity. **CLI** isolates dispatcher calls. The chart can compare these sources. Devices use browser events, while pages and referral percentages use visits only. Session endings count toward total events but are excluded from Visits and Actions.

The module ranking compares all modules in the selected audience. Select a row to filter the rest of the report. Visits and Actions affect just the ranking. The CLI view replaces these choices with Reads and Writes and shows failures, mean server latency, commands, and error codes. Empty days have zero calls and no latency sample.

The dashboard uses 7, 30, or 90 local calendar days, with today compared to the same elapsed time yesterday. The preceding period ends at the same local time as today. Its dashed line can be toggled from the chart legend. A single module replaces the active module count and session duration with page visits and actions. For CLI it replaces the active module count with write calls. Selecting a date narrows the ranking and details while the trend, summary, and daily CSV keep the whole filtered period.

The dashboard fixes both UTC ISO boundaries and follows pages of 5,000 rows in descending timestamp and ObjectId order. When `X-Metrics-More` is set, send the last row’s timestamp and ID as `before` and `id`. A failed read returns 503 and the dashboard discards the partial result. The legacy `?days=30` endpoint retains its 10,000-row cap and empty-array fallback.

The paginated report API requires `from` and `until` as canonical UTC ISO timestamps, with `from` earlier than `until` and a range no longer than 181 days. Both boundaries are inclusive. For example, with an authenticated admin session:

```sh
curl -G 'http://localhost:3091/api/metrics' \
  -H 'Cookie: lifeos_token=<admin-session-token>' \
  --data-urlencode 'from=2026-12-01T00:00:00.000Z' \
  --data-urlencode 'until=2026-12-31T23:59:59.999Z'
```

If the response has `X-Metrics-More: 1`, repeat the request with the same boundaries and add `before=<last-row-timestamp>` and `id=<last-row-_id>`. The cursor uses both fields to avoid skipping events that share a timestamp.

The compact widget compares UTC days up to the same time. The CLI summary uses a rolling day range and UTC calendar counts. Its existing `byAction` includes CLI calls, while server operations are excluded from devices and top paths.

```sh
lifeos list analytics --filter action cli_list --format json
lifeos list analytics --filter module expenses --format json
lifeos run analytics summary --format json
```
