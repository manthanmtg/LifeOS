# Backups Library (`src/lib/backups`)

The `src/lib/backups` directory implements JSON backup serialization, non-mutating restore validation, schedule math, and leased Telegram backup delivery for LifeOS.

## File Map

| File          | Responsibility                                                            | Key exports                                                                   |
| ------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `export.ts`   | Server-only backup serialization with secret redaction and size limit     | `MAX_ARCHIVE_JSON`, `serializeBackup`                                         |
| `prepare.ts`  | Non-mutating restore validation, ID preservation, and schema checking     | `prepareRestore`                                                              |
| `schedule.ts` | Schedule Zod contract, defaults, next-run calculation, and overview types | `scheduleSchema`, `defaults`, `nextBackup`, `Schedule`, `Run`, `Overview`     |
| `service.ts`  | Server-only schedule persistence, atomic leases, gzip upload, and history | `BackupError`, `overview`, `saveSchedule`, `runBackup`, `reserveManualBackup` |

## Consumers

- [`src/app/api/backups/route.ts`](../../app/api/backups/route.ts) — `GET`, `PUT`, and `POST` schedule management, due runs, and manual backups (`202` via `next/server` `after()`).
- [`src/app/api/export/route.ts`](../../app/api/export/route.ts) — Manual JSON export using `serializeBackup`.
- [`src/app/api/import/route.ts`](../../app/api/import/route.ts) — Backup restore using `MAX_ARCHIVE_JSON` and `prepareRestore`.
- [`src/lib/notifications/worker.ts`](../notifications/worker.ts) — Periodic worker hook invoking `runBackup`.
- [`src/components/settings/backups/ScheduledBackups.tsx`](../../components/settings/backups/ScheduledBackups.tsx) — Settings UI consuming `Overview` and `Schedule` types.

## Archive Export (`export.ts`)

`serializeBackup(db, pretty = false)` exports the `system`, `content`, and `metrics` collections into a version `"1.0"` JSON envelope (`{ version, exported_at, data: { system, content, metrics } }`) and returns `{ json, exported_at, records }`.

- `MAX_ARCHIVE_JSON` caps serialized archive size at `128 * 1024 * 1024` bytes (128 MiB).
- `system` documents pass through `stripSharing` from `@/lib/crop-history-sharing/state`.
- `content` queries exclude `noteShare` via MongoDB projection.
- A JSON replacer redacts object keys matching credential patterns (after stripping `_` and `-`): suffixes `apiKey`, `encryptionKey`, `password`, `secret`, `accessToken`, `refreshToken`, `botToken`, `webhookUrl`, plus exact names `credential`/`credentials`, `token`, `tokenHash`, `noteShare`, and `notificationWorker`.

## Restore Validation (`prepare.ts`)

`prepareRestore(input)` runs the same non-mutating checks before uploading a scheduled backup and before applying a restore. It returns either a `400`/`409` `NextResponse` via `ApiError` or `{ contentDocs, system, metrics }`:

- Rejects missing `data`, unsupported `version` values (only `"1.0"` when present), non-plain-object arrays, and collections exceeding `MAX_IMPORT_DOCS` (`50000`).
- Rejects missing, non-string, or duplicate `system._id` values (defaulting omitted `_id` to `"global"`).
- Strips `_id` from `content` and `metrics`, except where relational consistency requires preserving or remapping IDs:
  - **Lending**: Regenerates `ObjectId`s for `person` records with valid `BorrowerIdSchema` IDs, remaps `lending_loan.payload.borrower_id`, and forces `is_public = false`.
  - **Expense schedules**: Validates `ExpenseScheduleSchema`, valid `ObjectId` strings, ISO datetime timestamps, and optional `pending_post` (only allowed when `active` is true), preserves `_id`, and forces `is_public = false`.
  - **Recurring-sourced expenses**: Preserves `_id` when `payload.recurring_source_id` is a string.
  - Rejects duplicate restored `ObjectId`s across `contentDocs`.
- **Notes**: Validates `NoteSchema`, `RevisionSchema` (capped at `HISTORY_LIMIT`), base64 `blobs` matching `payload.files` count/byte lengths and `MAX_FILES_BYTES`, unique `noteKey(payload.name)` (`409` on conflict), removes `noteShare`, and forces `is_public = false`.
- **Blog posts**: Rejects duplicate `payload.slug` values (`409`).
- **Schema registry validation**: Validates every registered `module_type` against `legacySchemas` (preserving backward-compatible `emi_loan`, `idea`, and `vehicle` shapes) or `SchemaRegistry`. For `warranty_document`, `null` values in `coverage_id`, `service_id`, and `notes` are stripped before validation. On failure, only top-level schema-defined field names are returned in `details.field`.
- **Private-by-default normalization**: Writes back parsed `payload` and forces `is_public = false` for `journal_entry`, `place`, `insurance_policy`, `insurance_file`, `trip`, `reminder`, and `calendar_event`.
- **Insurance attachments**: Runs `validateInsuranceBackup(contentDocs)` to reject missing, duplicated, or damaged insurance files.
- Unregistered `module_type` values are preserved for backward compatibility.

## Scheduling Contract (`schedule.ts`)

| Field         | Type / constraint                                 | Default    |
| ------------- | ------------------------------------------------- | ---------- |
| `enabled`     | `boolean`                                         | `false`    |
| `destination` | `string` (max 100)                                | `""`       |
| `frequency`   | `"daily" \| "weekly" \| "monthly"`                | `"weekly"` |
| `weekday`     | integer `0..6` (UTC day match for `weekly`)       | `0`        |
| `day`         | integer `1..31` (clamped to last day of mo.)      | `1`        |
| `time`        | `HH:mm` 24-hour string                            | `"02:00"`  |
| `timezone`    | IANA timezone validated by `validateIanaTimezone` | `"UTC"`    |
| `silent`      | `boolean`                                         | `true`     |

`scheduleSchema` uses `z.strictObject`, so unknown fields are rejected. `nextBackup(schedule, after)` searches up to 31 days ahead in the configured timezone using `resolveLocalDateTimeToUtc` from `@/lib/notifications/time`.

## Delivery & Lease Lifecycle (`service.ts`)

State is persisted in two MongoDB collections:

- `backup_schedules` — singleton `{ _id: "global" }` storing `schedule`, optimistic concurrency `revision`, `nextAt`, retry `attempts`, and lease fields (`owner`, `leaseUntil`).
- `backup_runs` — execution ledger with `at`, `trigger` (`"manual" | "scheduled"`), `channel`, `status` (`"sent" | "failed" | "uncertain" | "retrying"`), `message`, optional `bytes`/`records`, and a TTL `expires` index set to 90 days.

Telegram destinations are restricted to enabled channels with `last_test_status === "success"`. Each destination ID is a SHA-256 digest of `[channel._id, config.chat_id, config.bot_username]`, binding approval to the exact bot and chat even if edited in place.

```mermaid
flowchart LR
  Claim["claimBackup (atomic lease: 600s)"] --> Guard["Check enabled & not restoring"]
  Guard --> Serialize["serializeBackup (<= 128 MiB)"]
  Serialize --> Validate["prepareRestore"]
  Validate --> Compress["gzip JSON"]
  Compress --> LeaseCheck["Confirm >120s lease & unchanged epoch"]
  LeaseCheck --> Send["sendTelegramDocument"]
  Send --> Record["Write backup_runs (90d TTL)"]
  Send -. "failed/uncertain" .-> Inbox["recordInbox alert"]
  Record --> Release["Release lease (advance retry if retryable)"]
```

Key operational guarantees:

- `saveSchedule(db, schedule, revision)` rejects unlocked-race or stale-revision updates with `BackupError` (mapped to HTTP `409` in `/api/backups`).
- Scheduled claims advance `nextAt` atomically _before_ upload so a lost acknowledgement cannot trigger a duplicate send.
- Transient, retryable `NotificationError` failures on scheduled runs reschedule up to 3 attempts with backoff `max(60 * 2^attempts, retryAfterSeconds)` seconds.
- Ambiguous transport failures (`telegram_timeout`, `telegram_network_error`, `telegram_malformed_response`) record status `"uncertain"` instead of auto-retrying.
- Manual backups claim the lease synchronously via `reserveManualBackup` and run `finishBackup` asynchronously in `after()`.
- Uploads are sent gzip-compressed and **unencrypted**; the Telegram caption labels them `JSON + gzip · Unencrypted`.

## Example Usage

### API (`GET` / `PUT` / `POST /api/backups`)

```ts
// Fetch overview (schedule, revision, eligible Telegram channels, history)
const res = await fetch("/api/backups");
const { data } = await res.json();

// Save an updated schedule using the current revision token
await fetch("/api/backups", {
  method: "PUT",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    revision: data.revision,
    schedule: {
      enabled: true,
      destination: data.channels[0].id,
      frequency: "weekly",
      weekday: 0,
      day: 1,
      time: "02:00",
      timezone: "UTC",
      silent: true,
    },
  }),
});

// Trigger a manual backup (returns 202 and completes in background via after())
await fetch("/api/backups", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ action: "manual", revision: data.revision }),
});
```

### Direct Helpers

```ts
import { serializeBackup } from "@/lib/backups/export";
import { prepareRestore } from "@/lib/backups/prepare";

const { json, exported_at, records } = await serializeBackup(db);
const prepared = prepareRestore(JSON.parse(json));
if (prepared instanceof Response) {
  // Invalid archive shape, duplicate keys, or schema failure
}
```

## Verification

Unit tests live in `src/lib/backups/__tests__/`:

- `prepare.test.ts` — archive validation and legacy normalization
- `schedule.test.ts` — timezone and monthly/weekly next-run calculation
- `integration.test.ts` — end-to-end route, lease, gzip upload, and restore tests (uses MongoDB via `LIFEOS_TEST_MONGO_PORT`)

```bash
pnpm test src/lib/backups/__tests__/prepare.test.ts src/lib/backups/__tests__/schedule.test.ts
```
