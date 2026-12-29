# Notifications (`src/lib/notifications`)

Core server-side and shared notification engine for LifeOS: source catalog, candidate planning and routing, encrypted channel credentials, idempotent delivery ledger, in-app inbox, provider adapters (Telegram, Slack, Discord), and background worker lanes.

Client-side inbox and form components live in [`src/components/notifications`](../../components/notifications/README.md), and admin routes live under `src/app/api/notifications/`.

## Architecture & Flow

```mermaid
flowchart LR
  Worker["worker.ts (15s reminders / 60s modules / 60s backups)"] --> Dispatch["dispatcher.ts"]
  Dispatch --> Plan["routing.ts (collectPlan)"]
  Plan --> Sources["sources/registry.ts (20 sources)"]
  Plan --> Catalog["catalog.ts (routes & event families)"]
  Plan --> Time["time.ts (timezone, catch-up, quiet hours)"]
  Dispatch --> Inbox["inbox.ts (notification_inbox)"]
  Dispatch --> Ledger["repositories.ts (notification_deliveries)"]
  Ledger --> Adapters["adapters/registry.ts (telegram / slack / discord)"]
  Crypto["crypto.ts -> src/lib/secret-box.ts"] --> Adapters
```

## File Map

| File                       | Role                                                                                                                                                     |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `catalog.ts`               | Client-safe `sourceCatalog`, `providers`, route helpers (`sourceRoute`, `eventFamily`, `eventEnabled`), and preset schedules.                            |
| `contracts.ts`             | Shared TypeScript interfaces and runtime constants (`DEFAULT_NOTIFICATION_SETTINGS`, TTL, lease, batch size, concurrency).                               |
| `schemas.ts`               | Zod schemas for preferences, candidates, settings updates, Telegram channels, and provider webhooks (`ChannelCreateSchema`, etc.).                       |
| `routing.ts`               | `moduleEnabled`, `destinations`, and `collectPlan` — validates candidates, enforces quiet hours, deduplicates catch-up offsets.                          |
| `dispatcher.ts`            | `runNotificationDispatch` — collects plan, writes inbox items, materializes deliveries, claims leases, and sends in groups.                              |
| `worker.ts`                | `startNotificationWorker`, `tick`, and `workerHealth` — independent `reminders` (15 s), `modules` (60 s), and `backups` (60 s).                          |
| `repositories.ts`          | MongoDB indexes, channel/delivery CRUD, DTO mapping, atomic lease claims, retry backoff, dead-letter transitions, and previews.                          |
| `inbox.ts`                 | In-app `notification_inbox` persistence (`recordInbox`), cursor pagination, and actions (`read`, `unread`, `dismiss`, `snooze`, `complete`, `read_all`). |
| `delivery-key.ts`          | SHA-256 `buildDeliveryDedupeKey` / `keyForChannel` for idempotent per-channel (and `"inbox"`) delivery deduplication.                                    |
| `destinations.ts`          | `moduleDestinations` — returns permitted non-secret destination metadata for editors and CLI clients.                                                    |
| `channel-config.ts`        | `runtimeConfig`, `channelConfig`, and `testChannel` handshake helpers shared by create, rotate, and test flows.                                          |
| `crypto.ts`                | Wraps [`src/lib/secret-box.ts`](../secret-box.ts) for AES-256-GCM credential encryption using `NOTIFICATION_ENCRYPTION_KEY` or DB key.                   |
| `messages.ts`              | `appOrigin` (strict `http:`/`https:` origin validation), `localLink`, and `externalMessage` (single + digest formatting).                                |
| `time.ts`                  | IANA timezone validation, cached `Intl.DateTimeFormat`, DST-safe `resolveLocalDateTimeToUtc`, `isCandidateDue`, and quiet hours.                         |
| `preferences.ts`           | `normalizeNotificationOffsetsDays` — deduplicates, sorts, keeps `0..365`, caps at 10, falls back to `[1]`.                                               |
| `people-preferences.ts`    | Per-person birthday and contact-reminder preference normalization helpers.                                                                               |
| `recurring-preferences.ts` | Recurring expense notification preference helpers.                                                                                                       |
| `api-auth.ts`              | `requireNotificationAdmin` — verifies the `lifeos_token` cookie via [`src/lib/auth.ts`](../auth.ts).                                                     |
| `errors.ts`                | `NotificationError` (`code`, `retryable`, `retryAfterSeconds`), `toNotificationError`, and `sanitizeErrorMessage`.                                       |
| `adapters/registry.ts`     | `getNotificationAdapter` dispatcher for `telegram`, `slack`, and `discord` with runtime config type checks.                                              |
| `adapters/telegram.ts`     | Bot API adapter (`getMe` / `sendMessage`, 4096-char limit) plus `sendTelegramDocument` (50 MB cap for backups).                                          |
| `adapters/webhook.ts`      | Shared Discord (`allowed_mentions: { parse: [] }`, `flags: 4`, 2000-char limit) and Slack (plain text, `mrkdwn: false`) adapter.                         |
| `sources/registry.ts`      | Exports `notificationSources` aggregating individual, `agendaSources`, `usageSources`, `routineSources`, and combined `health`.                          |

## Sources (`sourceCatalog`)

Keep `catalog.ts` free of server-only imports; it is shared by routing, API validation, and the settings UI.

| `SourceId`          | Module Slug          | Default Enabled | Events                                                                                           |
| ------------------- | -------------------- | --------------- | ------------------------------------------------------------------------------------------------ |
| `recurring_expense` | `recurring-expenses` | `true`          | `renewal`                                                                                        |
| `person`            | `people`             | `true`          | `birthday`, `contact_reminder`                                                                   |
| `health_profile`    | `health`             | `true`          | `vaccination:*`, `refill:*`, `appointment:*`                                                     |
| `warranty_item`     | `warranty`           | `true`          | `warranty_expiry:*`                                                                              |
| `reminder`          | `reminders`          | `true`          | `due_*`                                                                                          |
| `wishlist_item`     | `wishlist`           | `true`          | `wish_reminder`                                                                                  |
| `maintenance_task`  | `maintenance`        | `false`         | `task_due`                                                                                       |
| `insurance_policy`  | `insurance`          | `true`          | `premium`, `expiry`, `maturity`, `claim_follow_up`, `waiting`, `income`, `money_back`            |
| `vehicle`           | `vehicle`            | `false`         | `insurance_expiry`, `emissions_expiry`, `service_due`, `service_odometer:*`, `document_expiry:*` |
| `emi_loan`          | `emi-tracker`        | `false`         | `installment_due:*`, `loan_completion`                                                           |
| `lending_loan`      | `lending`            | `false`         | `repayment_due`, `repayment_overdue`                                                             |
| `todo`              | `todo`               | `false`         | `task_due`, `task_overdue`                                                                       |
| `compass_task`      | `compass`            | `false`         | `critical_deadline`, `review`, `task_due`                                                        |
| `expense`           | `expenses`           | `false`         | `budget_threshold`, `overspending`, `monthly_summary`                                            |
| `ai_usage`          | `ai-usage`           | `false`         | `usage_limit`, `quota_exhausted`, `sync_failure`                                                 |
| `habit`             | `habits`             | `false`         | `check_in`, `streak_at_risk`, `milestone`                                                        |
| `fitness_workout`   | `fitness`            | `false`         | `workout`, `weekly_progress`                                                                     |
| `shopping_list`     | `shopping-list`      | `false`         | `shopping_reminder`                                                                              |
| `book`              | `bookshelf`          | `false`         | `reading_goal`                                                                                   |
| `reading_item`      | `reading`            | `false`         | `unread_digest`                                                                                  |

> Note: For `health_profile`, `eventEnabled` defaults non-`vaccination` families to `false` unless explicitly enabled on the route so existing vaccination configs never opt users into other medical alerts.

## Collections, Defaults & Delivery Semantics

- **MongoDB collections**: `notification_channels` (encrypted credentials), `notification_deliveries` (unique `dedupe_key`, TTL on `expire_at`), `notification_inbox` (TTL on `expires`), and `system` (`_id: "global"` stores `notificationSettings`, `notificationWorker`, `notificationLastDispatchAt`, and optional `notificationEncryptionKey`).
- **Constants** (`contracts.ts`): `DEFAULT_NOTIFICATION_SETTINGS` (`enabled: false`, `timezone: "UTC"`, `deliveryHour: 9`, `catchUpHours: 36`), `NOTIFICATION_DELIVERY_TTL_DAYS = 90`, `NOTIFICATION_LEASE_MINUTES = 5`, `NOTIFICATION_BATCH_SIZE = 10`, `NOTIFICATION_MAX_BATCH_SIZE = 100`, `NOTIFICATION_SEND_CONCURRENCY = 5`.
- **Retries & dead-lettering** (`repositories.ts`):
  - `claimNextNotificationDelivery` atomically leases `pending`, due `failed`, or lease-expired `processing` deliveries matching the current run's authorized `dedupe_key` set.
  - Retryable errors back off `5 min` after attempt 1 and `30 min` thereafter (respecting `retryAfterSeconds` capped at `6 hours`).
  - Non-retryable errors or attempts `>= 3` transition to `dead_letter`.
  - Reminders and wishlist items are re-checked live before send (`currentReminderTitle`, `currentWishTitle`); inactive items are dead-lettered.
- **Prioritization & digests**: `urgent` routes rank ahead of exact-instant (`scheduled_at`) candidates, which rank ahead of day-based candidates. Digest-eligible candidates are grouped per destination channel while each member keeps its own claim, retry, and acknowledgement.
- **Worker coordination** (`worker.ts`): Multi-replica slots are claimed atomically via `notificationWorker.<lane>.tick` in `system`. Each lane timer calls `.unref()` and guards against overlapping local ticks.
- **Security**:
  - `externalMessage` only builds absolute URLs from a configured `appOrigin` or `LIFEOS_APP_ORIGIN`, never from an incoming `Host` header.
  - `sanitizeErrorMessage` redacts Telegram bot tokens matching `/bot\d+:[A-Za-z0-9_-]+/g`.
  - `webhookAdapter` disables redirects (`redirect: "error"`) with a 10 s timeout and retries only on HTTP `408`, `429`, `>= 500`, or network errors.
  - `moduleDestinations` and `toNotificationChannelDto` never expose decrypted secrets or full Telegram chat IDs (masked as `****<last4>`).

## API Routes

Routes under `src/app/api/notifications/`: `overview`, `settings`, `preview`, `dispatch`, `deliveries`, `encryption-key`, `inbox`, `channels`, `channels/[id]`, and `channels/[id]/test`.

## Example Usage

```ts
import { runNotificationDispatch } from "@/lib/notifications/dispatcher";
import {
  sourceRoute,
  eventFamily,
  eventEnabled,
} from "@/lib/notifications/catalog";

const route = sourceRoute(settings, "health_profile");
const family = eventFamily("health_profile", "vaccination:tetanus");
const enabled = family ? eventEnabled("health_profile", route, family) : false;

const summary = await runNotificationDispatch({
  lane: "reminders",
  batchSize: 50,
});
```

## Tests

Run focused unit tests for the notification engine:

```bash
NODE_ENV=test pnpm vitest run src/lib/notifications
```
