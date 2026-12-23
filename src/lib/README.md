# LifeOS Core Library (`src/lib`)

The `src/lib` directory is the shared service layer for LifeOS. It provides:

- Content schema validation contracts used by API routes.
- Data and persistence helpers for system state and MongoDB.
- Module ordering/search utilities for admin shell features.
- Build and deployment metadata helpers for Settings -> About.
- Notification contracts, adapters, source registries, encryption, and dispatch.
- Lightweight UI utility helpers for analytics, formatting, and class merging.

Keep changes in this directory small and API-oriented; most module behavior should remain in `src/modules` and `src/app`.

## Module map

| File                   | Responsibility                                                         | Key exports                                                   |
| ---------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------- |
| `schemas.ts`           | Authoritative Zod payload contracts and module schema registry         | `SchemaRegistry`, `*Schema` exports                           |
| `types.ts`             | Shared interfaces used by API contracts and content typing             | `SystemConfig`, `ContentDocument`                             |
| `admin-modules.ts`     | Module registry filtering + sorting for dashboard navigation           | `getDisabledModules`, `getOrderedAdminModules`                |
| `mongodb.ts`           | MongoDB client caching and database factory                            | `getDb`                                                       |
| `seed.ts`              | First-run bootstrap for system config and indexes                      | `ensureSystemConfig`                                          |
| `auth.ts`              | JWT sign/verify helpers for admin auth middleware/API auth             | `signToken`, `verifyToken`                                    |
| `api-response.ts`      | Shared NextResponse helpers for consistent JSON shape                  | `ApiSuccess`, `ApiError`, `ApiValidationError`, `ApiNotFound` |
| `module-search.ts`     | Tokenized matching for module search with score and highlights         | `getModuleSearchResults`, `highlightText`                     |
| `analytics.ts`         | Client-side analytics event sender used by widgets and feature actions | `trackEvent`                                                  |
| `metrics-cache.ts`     | Cached metric aggregation for visit-tier sorting and dashboards        | `getTieredVisits`                                             |
| `formatters.ts`        | Currency/number formatting helpers                                     | `formatNumber`, `formatCurrency`                              |
| `build-info-config.ts` | Node/build-time About metadata resolver                                | `resolveBuildInfo`                                            |
| `build-info.ts`        | Browser-safe About metadata contract and formatters                    | `APP_BUILD_INFO`, `formatBrowserDeploymentTime`               |
| `utils.ts`             | Tailwind class merge helper                                            | `cn`                                                          |
| `cropImage.ts`         | Browser-side image crop utility for image upload/edit flows            | `getCroppedImg`                                               |
| `notifications/`       | Scheduled reminders over Telegram, Slack and Discord                   | `runNotificationDispatch`, source and adapter registries      |

## Zod schema registry (`SchemaRegistry`)

`SchemaRegistry` maps `module_type` values (stored in the `content` collection) to the payload schemas used by:

- `POST /api/content`
- `PUT /api/content/[id]`
- module-level admin editors during read/validation paths

Current `module_type` keys:

- `expense`
- `blog_post`
- `portfolio_profile`
- `recurring_expense`
- `reading_item`
- `book`
- `idea`
- `habit`
- `calculator_profile`
- `metric`
- `compass_task`
- `emi_loan`
- `crop_history`
- `rain_area`
- `rain_entry`
- `todo`
- `shopping_list`
- `portfolio_resume`
- `ai_usage`
- `person`
- `vehicle`
- `maintenance_task`
- `health_profile`
- `whiteboard_note`
- `binge_item`
- `deck`
- `bill`
- `bill_folder`

See the registry in `src/registry.ts` for module-to-content-type mapping used by admin modules and widgets.

## Data layer usage pattern

### System bootstrap in server routes

```ts
import { ensureSystemConfig } from "@/lib/seed";

export async function GET() {
  await ensureSystemConfig();
  // continue request logic
}
```

### Fetching a database instance

```ts
import { getDb } from "@/lib/mongodb";

const db = await getDb();
const collection = db.collection("content");
```

### Standardized API responses

```ts
import { ApiSuccess, ApiValidationError } from "@/lib/api-response";

if (!payloadValid) {
  return ApiValidationError(validation.error.format());
}

return ApiSuccess({ id: result.insertedId.toString() });
```

### Module ordering and visibility logic

```ts
import { getOrderedAdminModules } from "@/lib/admin-modules";

const modules = getOrderedAdminModules(systemConfig);
// feed modules into sidebar or command palette collections
```

### Client analytics helper

```ts
import { trackEvent } from "@/lib/analytics";

trackEvent({
  module: "dashboard",
  action: "widget_open",
  label: "expenses-widget",
});
```

## Settings About build metadata

`build-info-config.ts` is the Node-only resolver used by `next.config.ts`.
It reads `package.json` version, safe deployment variables, and local Git
fallbacks once when Next configuration is evaluated. It never spreads
`process.env`, never requires Git to be present, and only returns the explicit
public fields needed by Settings -> About.

`build-info.ts` is browser-safe. It reads only the seven
`NEXT_PUBLIC_LIFEOS_*` values inlined by Next config and formats them for the
About tab. Do not import `build-info-config.ts` from client components.

Metadata priority:

1. Explicit `LIFEOS_*` build overrides.
2. Vercel or GitHub Actions build metadata.
3. Local Git fallback for commit and branch when `.git` is available.
4. `Unavailable` for optional fields that still cannot be resolved.

The automatic `deployedAt` value is artifact build/config time. If a deployment
pipeline knows the exact provider publish time, set `LIFEOS_DEPLOYED_AT` to an
ISO 8601 timestamp during the build. Generic self-hosted or Docker builds still
show version, build time, local context, and any Git revision that can be read.

## File-level notes

### `schemas.ts`

- Keep helper types (`CalendarDateSchema`, `CurrencyCodeSchema`, etc.) internal unless a new module needs sharing.
- Export concrete schema constants when they are used across routes/APIs.
- Update `SchemaRegistry` whenever a new `contentType`/module is introduced.

### `admin-modules.ts`

- `getOrderedAdminModules` respects `orderingStrategy` and `moduleOrder` from `SystemConfig`.
- Strategy modes:
  - `name`: alphabetical
  - `visits`: module visit tiers from `tieredVisits`
  - `custom`: explicit `moduleOrder`
- Disabled modules are derived from `SystemConfig.moduleRegistry`.

### `metrics-cache.ts`

- Aggregates 90 days of metrics into 7/30/60/90 day buckets.
- Caches results in-memory for 5 minutes.
- If MongoDB aggregation fails, stale cache is returned when available to avoid UI breakage.

### `auth.ts`

- Uses `jose` HMAC HS256 with issuer/audience constants.
- Requires `JWT_SECRET` from environment variables.

### `notifications/`

**Sources and preferences.** Register a source in `catalog.ts` and
`sources/registry.ts`. The catalog declares its content discriminator, module
slug, allowed events and default enablement. Implement both collection and
activation counts from `contracts.ts`. Modules own eligibility, date rules and
message content. A source emits a candidate per event occurrence and offset.
Use a stable document ID and include the subrecord ID in events for repeated
entries. Never generate a new ID during collection.

| Source            | Event families                                                                     | Route default                            |
| ----------------- | ---------------------------------------------------------------------------------- | ---------------------------------------- |
| recurring_expense | renewal                                                                            | On                                       |
| person            | birthday, contact_reminder                                                         | On for opted-in people                   |
| health_profile    | vaccination, refill, appointment                                                   | Only vaccination                         |
| warranty_item     | warranty_expiry                                                                    | On                                       |
| reminder          | due                                                                                | On for opted-in reminders                |
| wishlist_item     | wish_reminder                                                                      | On for wanted items with a reminder date |
| maintenance_task  | task_due                                                                           | Off                                      |
| vehicle           | insurance_expiry, emissions_expiry, service_due, service_odometer, document_expiry | Off                                      |
| emi_loan          | installment_due, loan_completion                                                   | Off                                      |
| lending_loan      | repayment_due, repayment_overdue                                                   | Off                                      |
| todo              | task_due, task_overdue                                                             | Off                                      |
| compass_task      | critical_deadline, review, task_due                                                | Off                                      |
| expense           | budget_threshold, overspending, monthly_summary                                    | Off                                      |
| ai_usage          | usage_limit, quota_exhausted, sync_failure                                         | Off                                      |
| habit             | check_in, streak_at_risk, milestone                                                | Off                                      |
| fitness_workout   | workout, weekly_progress                                                           | Off                                      |
| shopping_list     | shopping_reminder                                                                  | Off                                      |
| book              | reading_goal                                                                       | Off                                      |
| reading_item      | unread_digest                                                                      | Off                                      |

**Routing.** Global delivery and inbox recording default to off.
`PUT /api/notifications/settings` patches supplied fields and replaces each
named route. The following example records alerts in the private inbox,
keeps Reminders inbox-only and lets their alerts through quiet hours.

```json
{
  "enabled": true,
  "inbox": true,
  "timezone": "Asia/Kolkata",
  "deliveryHour": 9,
  "deliveryMinute": 15,
  "catchUpHours": 6,
  "quietHours": { "start": "22:00", "end": "07:00" },
  "routes": {
    "reminder": {
      "enabled": true,
      "channel_ids": [],
      "events": { "due": { "enabled": true, "urgent": true } }
    }
  }
}
```

Omitting `channel_ids` permits all active channels, including future ones.
An empty list permits no external channels. Event, relationship and item lists
can only narrow the module list. Deleted or paused channels never trigger a
fallback. Disabled modules are skipped. Set `inbox: false` on a route to exclude
it from the inbox. Editors query `GET /api/notifications/channels?source=person&event=birthday`
for permitted destinations. Use the family name for rules and the full event
identifier for occurrences, such as `vaccination:<id>`.

**Timing.** Calendar sources supply local dates and integer lead days.
The scheduled date is the occurrence date minus the lead. A route can override
the global clock with `deliveryTime` in HH:mm format. The earlier instant wins
for repeated local times and the first valid time follows a DST gap. The planner
keeps the latest applicable offset per occurrence. Quiet hours defer nonurgent
alerts while they remain eligible. The catch-up window defaults to 36 hours
and accepts 1–168 hours. Calendar alerts with `digest: true` can be grouped by
destination within batches of ten. Urgent and timed alerts stay separate.

Timed sources set `scheduled_at` to an ISO UTC instant and `scheduled_date` to
its date in the configured timezone. Their delivery bypasses the daily clock.
These include reminder slots, service mileage, Compass reviews, spending
thresholds, AI usage and habit milestones. AI alerts use saved costs, sync
results and limit observations. The worker makes no extra AI provider calls.

Reminder payloads accept `alert_offsets_minutes` (up to ten unique offsets,
default `[0]`) and optional `repeat_alert_minutes` (1–10080). The original
`due_<epochMs>` identity remains valid. Advance and repeat slots append their
timestamp. A missed interval produces only the latest applicable alert.
Snooze resets the alert clock for the occurrence. Completion advances a
recurring reminder or stops a one-time reminder.

**Preview and scheduling.** `GET /api/notifications/preview` runs the same
planner even while paused. It reads up to 100 destinations without writing or
sending. `src/instrumentation.ts` starts independent 15-second reminder and
one-minute module scans on persistent production Node servers. Replicas claim
each time slot in MongoDB. Each scan handles up to 100 external deliveries.
`GET /api/notifications/dispatch` returns the older of the two latest completed
checks and a combined issue count. Manual `POST` handles ten deliveries.
See the [deployment guide](../../README.md) for the optional minute scheduler.
Configure `LIFEOS_APP_ORIGIN` or save an HTTP(S) origin under Edit schedule to
include internal links in external messages. Incoming host headers are ignored.

**Private inbox.** The admin-only `GET /api/notifications/inbox` supports
`view=count`, `view=unread` and cursor pagination. PATCH accepts read, unread,
read_all, dismiss, snooze and reminder completion. Reminder actions check the
current due time and document version before modifying the source. Other
snoozes only hide the notice for ten minutes. Inbox snapshots can contain
private titles and details. They expire after 90 days. Channel credential
encryption does not encrypt message history.

**Delivery ledger.** MongoDB deduplicates each document, event, occurrence
date, offset and channel. Claims use a five-minute lease. Transient failures
retry on a later run after at least five minutes, then 30 minutes, subject to
provider delay and the original eligibility window. Every run checks live
eligibility and refreshes message content before retrying. Permanent errors
and the third failed attempt stop automatic retries. Delivery is best effort.
A process crash after a provider accepts a message but before acknowledgement
can still produce a duplicate. Delivery snapshots expire after 90 days.

**Channels.** `channel-config.ts` runs a provider test before storing or
rotating credentials. Telegram accepts `bot_token` and `chat_id`. Slack and
Discord accept `webhook_url` for their respective HTTPS provider endpoints.
Settings creates paused connections. Direct Telegram API creation retains the
legacy enabled default. Keep credentials out of DTOs, error text and logs.
The environment encryption key takes precedence over the generated system key.

Run the reminder regression suite with
`pnpm test src/modules/reminders src/lib/notifications src/lib/cli/__tests__/reminders.test.ts src/components/notifications`.
The cross-stack CI job also runs the delivery tests against MongoDB. To run those locally, use a disposable MongoDB server with
`LIFEOS_TEST_MONGO_PORT=27937 pnpm test src/lib/notifications/__tests__/integration.test.ts`.
Each test creates and removes a random database and mocks provider HTTP calls.
The recurrence tests advance the worker clock through two occurrences and check
the delivery ledger, inbox actions and channel restrictions.

## Related docs

- `AGENTS.md`: developer run contract and repo-wide conventions
- `src/lib` consumers: `src/app`, `src/components`, `src/modules`, `src/registry.ts`
