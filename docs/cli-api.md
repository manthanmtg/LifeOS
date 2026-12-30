# LifeOS CLI API (v1) — wire contract

Current as of commit `7724994`. This is the contract as **implemented**;
`cli_plan/server.md` is the original design document and is superseded where
noted (feature flag default, app-served wheel, wave-C expenses actions).

The machine-readable source of truth is `GET /api/cli/v1/capabilities` — this
document explains the shapes; the endpoint enumerates every resource, action,
schema, filter and state.

## Endpoints

| Endpoint                                         | Auth                   | Purpose                                                                                                   |
| ------------------------------------------------ | ---------------------- | --------------------------------------------------------------------------------------------------------- |
| `GET /api/cli/v1/session`                        | Bearer PAT             | Validate a token; returns `apiMajor`, `generationId`, `mode`, `expiresAt`                                 |
| `GET /api/cli/v1/capabilities`                   | Bearer PAT             | Discovery: modules, resources, actions, schemas, filters, states                                          |
| `GET /api/cli/v1/resources/{resource}/{action}`  | Bearer PAT             | Read actions (query parameters)                                                                           |
| `POST /api/cli/v1/resources/{resource}/{action}` | Bearer PAT             | Writes and read-mode computations (JSON body)                                                             |
| `GET /api/cli/wheel`                             | none                   | 302 to the app-served wheel (`public/cli/…`); curl-friendly entrypoint (pipx needs the direct `.whl` URL) |
| `GET /api/cli/install-info`                      | none                   | `{version, wheelUrl, sha256, installCommand, …}`                                                          |
| `GET/POST/DELETE /api/admin/cli-token`           | Browser cookie session | PAT management (Settings panel); bearer tokens rejected                                                   |

Feature gate: `LIFEOS_CLI_ENABLED` is **on by default**; set `false` to disable.
Disabled deployments return 404 `CLI_DISABLED` on CLI routes and hide the
Settings panel.

## Authentication

- Exactly one credential: `Authorization: Bearer lifeos_pat_…`. A cookie, a
  JWT in the bearer header, or both together are rejected (401).
- Clients should send `X-LifeOS-CLI-Version: 1`; a different API major is
  rejected with 426 `INCOMPATIBLE_VERSION`. Omitting the header is tolerated.
- Verification is constant-time against a stored SHA-256 digest; expired,
  revoked, unknown and malformed tokens are indistinguishable (401).
- Reads always hit the primary; revocation takes effect on the next request.
  An already-authorized operation may finish.

## Envelopes

Success (HTTP 2xx):

```json
{
  "success": true,
  "data": { "…": "…" },
  "meta": { "apiVersion": 1, "requestId": "req-uuid" }
}
```

Lists use `data: [...]` plus `meta.nextCursor` (`null` at the end). Creates
return 201. Every response carries `Cache-Control: private, no-store` and an
`X-Request-Id` header.

`GET /session` returns `data.tokenName` — the human name of the token
(since 1.2.0; older servers omit the field, and the client renders a dash).

> **Client rendering note:** from `lifeos` 1.1.0, the human `table` format is
> tty-adaptive — terminals get Rich-rendered tables (same content, colored
> status labels), pipes and redirects get the byte-identical plain text this
> document describes, and `--format json` is identical in both cases. The
> interactive `lifeos tui` and `lifeos fuzzy` surfaces are client-only and add
> no wire surface.

Failure (non-2xx):

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "The expense changed since it was observed…",
    "resource": "expenses",
    "action": "update",
    "hint": "Get the current record and retry."
  },
  "meta": { "apiVersion": 1, "requestId": "req-uuid" }
}
```

`details` carries field paths and constraints for validation failures — never
the submitted values.

## Error codes → HTTP → CLI exit

| HTTP        | Code                                                      | Exit | Meaning                                                              |
| ----------- | --------------------------------------------------------- | ---- | -------------------------------------------------------------------- |
| 400/413/422 | `INVALID_INPUT` / `INPUT_TOO_LARGE` / `VALIDATION_FAILED` | 2    | Bad input, oversized body (resource-specific cap), schema validation |
| 401         | `INVALID_TOKEN`                                           | 3    | Missing/invalid/revoked/expired token                                |
| 403         | `INSUFFICIENT_SCOPE` / `MODULE_DISABLED`                  | 4    | Read-only token on a write; module toggled off in Settings           |
| 404         | `RESOURCE_UNKNOWN` / `ACTION_UNKNOWN`                     | 2    | Unknown name; `hint` carries closest suggestions                     |
| 404         | `RECORD_NOT_FOUND`                                        | 5    | Missing id, wrong module, or missing parent                          |
| 409         | `CONFLICT`                                                | 6    | Observed version/settings are stale — re-read and retry              |
| 422         | `MODULE_NOT_ELIGIBLE` / `ACTION_NOT_ELIGIBLE`             | 7    | Requires the browser; `hint` names the UI path                       |
| 501         | `ACTION_PLANNED`                                          | 7    | Not implemented yet; `hint` names the delivery wave                  |
| 404/426     | `CLI_DISABLED` / `INCOMPATIBLE_VERSION`                   | 8    | Feature off / client major mismatch                                  |
| 429/5xx     | `RATE_LIMITED` / `SERVICE_UNAVAILABLE` / `INTERNAL_ERROR` | 9    | Retry with backoff; `Retry-After` when known                         |

## Records, versions and concurrency

- Records project as `{ id, version, is_public, created_at, updated_at,
payload }`. `version` is an opaque `v1-<32 hex>` digest of the payload,
  visibility and timestamps.
- `update` and `delete` require the observed `version`. The mutation is
  conditioned on the stored state, so a same-millisecond browser edit is
  detected as 409 `CONFLICT` instead of being overwritten.
- Undefined payload fields are stripped before storage so version digests
  match after a Mongo round trip.

## Pagination

- Keyset by `(module_type, _id)` descending. `limit` default 50, max 100.
- Cursor is opaque base64url encoding `{version, resource, lastKey, filter
fingerprint}`. Reuse with different filters or across resources → 400.
- Pages reflect live data; there is no snapshot guarantee.

## Body limits

- POST bodies are capped at 256 KiB, except `health`, `insurance`, `people`, `blog`, `slides`, `bills`, `warranty`, `expense-spaces`, and `expense-spaces.entries`, which allow 15 MiB (`INPUT_TOO_LARGE`, 413). Bodies are streamed and bounded before parsing.
- Health lists return profile name and type only (filterable by `type` and `search`); get retrieves the full private profile. `date_of_birth` accepts `YYYY-MM-DD` or ISO datetimes. Updates replace supplied top-level arrays, so fetch the profile and preserve sibling records when editing them.
- Expenses `export` caps at 5,000 rows; narrow the filters to export more.

## Module gating

Actions check the owning module's admin enablement (missing config = enabled)
before running, plus any declared dependencies (e.g. `lending` borrowers will
require `people`). Disabled modules return 403 `MODULE_DISABLED`.

## Personal access tokens

Named multi-token store in the Mongo `cli_credentials` collection: one
document per token, stored outside `system`/`content`/`metrics` so ordinary
backups never contain token material. Up to 10 tokens per installation; the
legacy singleton (`_id: "admin"`) migrates lazily into a token named
`default`.

- Token: `lifeos_pat_` + 43 base64url chars (32 random bytes); only the
  SHA-256 digest is stored.
- `POST /api/admin/cli-token` creates a named token (`{name, mode,
lifetimeDays}`; 409 on duplicate name or the 10-token cap). The plaintext
  token appears exactly once, in the 201 response.
- Device approval (same machine): the `/admin/cli/link` app page (admin
  session) mints a token on the admin's click and delivers the plaintext to
  the CLI's loopback receiver — the token is never displayed, and only
  loopback callbacks are accepted.
- Device login (cross machine): `POST /api/cli/v1/device/start` +
  `POST /api/cli/v1/device/poll` — the CLI registers a private 43-char
  deviceCode (stored as a digest) plus a short `userCode`; the admin
  approves on `/admin/cli/device` (`POST /api/admin/cli-device/approve`,
  or `/deny`), which mints the named token and parks it AES-256-GCM
  encrypted in `cli_device_logins` for at most 10 minutes. The first poll
  after approval delivers the plaintext exactly once and consumes the
  login. Requires an encryption key (LIFEOS_SECRET_KEY or
  NOTIFICATION_ENCRYPTION_KEY).
- `POST /api/admin/cli-token/[tokenId]/rotate` replaces the secret in place
  (same name/mode, fresh expiry); stale ids return 409.
- `POST /api/admin/cli-token/[tokenId]/revoke` revokes by token id and keeps
  the row as an audit tombstone; repeated revokes succeed.
- `DELETE /api/admin/cli-token/[tokenId]` removes the row; refused with 409
  while the token is still active.
- `GET /api/admin/cli-token` lists all tokens (metadata only, never digests).
- Modes: `read` or `read/write` (write implies read). Lifetime: 30 or 90 days.
- `generationId` in CLI-facing responses is the per-token id (backwards
  compatible with the old rotation contract).

## Expenses filters & schedules

`expenses` `list` and `run expenses export` support `category`, `type`
(`income`/`expense`), `currency`, `account` (`Cash`, `Debit Card`, `Credit Card`,
`Bank Transfer`, `UPI`, `Other`), `from`/`to` (`YYYY-MM-DD`, inclusive `from`
and exclusive `to`), and `search` (case-insensitive substring across
description, merchant, category, subcategory, and tags).

The `expenses` resource exposes schedules owned by the Expenses ledger.

| Action            | Token mode | Input                                                                                             |
| ----------------- | ---------- | ------------------------------------------------------------------------------------------------- |
| `list-schedules`  | Read       | Empty. Returns `schedules` with IDs and versions.                                                 |
| `create-schedule` | Write      | Schedule fields.                                                                                  |
| `update-schedule` | Write      | Schedule ID, observed version, and replacement schedule fields. Set `active` to `false` to pause. |
| `post-recurring`  | Write      | Empty. Returns `created`, `skipped`, and `failed` counts.                                         |

Schedule fields include `description`, `amount`, `category`, `billing_cycle`
and the UTC calendar date `next_date` in `YYYY-MM-DD` format. Optional fields
are `currency` (USD), `account` (UPI), and `active` (true). The server assigns
the billing day for the schedule. Pass schedule fields as the JSON input
object for CLI create and update commands.

```sh
lifeos run expenses list-schedules --format json
lifeos run expenses create-schedule --input schedule.json
lifeos run expenses update-schedule "$schedule_id" --version "$version" --input schedule.json
lifeos run expenses post-recurring
```

### Habits

Habits supports `list` (filters: `frequency` in `daily`/`weekly`, `search` across name and description), `get`, `create`, `update`, and `delete` for habit records with typed flags (`--name`, `--description`, `--frequency`, `--target-count`, `--color`) or `--input FILE|-`, including completion history. Use `lifeos run habits check-in <ID> --version <VERSION> --date YYYY-MM-DD` (or `--input`) to increment that day's count up to the target. `undo-check-in` removes the day's completion with the same flags. `metrics` returns dashboard statistics for `--date YYYY-MM-DD` (or `--input`). `settings-get` and `settings-update` manage habit defaults and display preferences with a settings version (`settings-update` accepts typed flags `--default-frequency`, `--default-target`, `--week-start-mon`, `--heatmap-months` or `--input FILE|-`). Discover input schemas with `lifeos describe habits ACTION`.

### Blog

`blog` supports `list` (filters: `slug`, `status` in `draft`/`published`/`archived`, `tag`, `search`), `get`, `create`, `update`, and `delete` for posts, including Markdown, tags, SEO fields, and draft, published, or archived status (`published_at` accepts `YYYY-MM-DD` or ISO datetimes). Create and update accept the schema shown by `lifeos describe blog create`. Use `lifeos run blog publish <ID>`, `lifeos run blog unpublish <ID>`, `lifeos run blog restore <ID>`, or `lifeos run blog set-visibility <ID> --input visibility.json` (or `--public true|false` in the CLI) with the observed version; unpublish archives the post and restore returns an archived post to draft. Publishing sets the publication date if absent and preserves an existing date. Created posts are eligible for public display when published. Browser-only editing conveniences remain available in the admin UI.

### People

`people` supports `list` (filters: `relationship`, `favorite`, `tag`, `search`), `get`, `create`, `update`, and `delete` for contacts. The JSON payload includes favorites, interactions, notification preferences, and base64 documents and profile pictures. Use `lifeos describe people create` for the schema. Updates replace supplied arrays, so fetch the record first and submit the complete revised array with its observed version. When changing `interactions` without specifying `last_contacted`, the server derives `last_contacted` from the latest interaction date as the browser does. Module-wide notification settings remain in the browser.

### Fitness

`fitness` (`fitness_workout`, list filters: `activity`, inclusive `from`/`to` `YYYY-MM-DD`, `search`), `fitness.weigh-ins` (`fitness_weigh_in`, list filters: inclusive `from`/`to` `YYYY-MM-DD`, `search`), and `fitness.bca` (`fitness_bca`, list filters: `device`, inclusive `from`/`to` `YYYY-MM-DD`, `search`) expose private CRUD under the Fitness module. Use `lifeos describe RESOURCE create --format json` to discover the input schema. Each record uses a `YYYY-MM-DD` calendar date. BCA scans preserve reported values including segmental measurements, impedance by frequency, and custom metrics. The optional attachment accepts a base64 PDF, JPEG, PNG, or WebP up to 5 MiB. Send `attachment: null` to remove it. Updates merge top-level fields and replace any supplied arrays or nested objects. A scan's weight appears in the app's shared weight history. The standalone weigh-in resource lists records entered as weigh-ins.

#### BCA entry in CLI 1.26.0

`lifeos describe fitness.bca create --format json` returns the scan schema in `data.actions[0].inputSchema`. Required fields are `date` and `weight_kg`. Use `lifeos create fitness.bca --input scan.json --format json` or pipe one JSON object to `--input -`. The client also accepts every scalar as a hyphenated flag. The three control fields accept signed kg. `--segments` takes a JSON object, `--impedance` and `--custom-metrics` take JSON arrays. Use one row per unique `frequency_khz`, with readings in ohms. The [complete synthetic scan](../tests/fixtures/cli-v1/fitness.bca.json) exercises every property.

On create or update, `--report FILE` may accompany either typed measurements or `--input` without an `attachment` key. The client converts the local file into `attachment` with `filename`, `content_type`, and base64 `data` before submitting the usual authenticated request. JSON never triggers a local file read. Reports are stored as supplied. The CLI does not extract measurements. For scripted edits, pass the observed version with `--version`. Keep JSON responses private because they include embedded reports.

### Insurance

Client 1.21.0 adds typed insurance flags and named actions. The guarded `insurance` resource stores private `insurance_policy` records. GET `list` accepts `search`, `category`, `status` (Active, Upcoming, Expired, Matured, Archived), `phase` (Paying, Waiting, Income, Upcoming, Expired, Matured, Archived), `currency`, `notify` and `asOf`. Rows include `status`, `phase` (null when no life policy timeline applies), `nextDue` (empty when unscheduled) and `annualPremium`. GET `get` returns the full policy. POST `create` requires name, insurer and category. POST `update` merges supplied top-level fields, replacing any supplied arrays. Payment or claim history locks the currency. Use the capabilities schemas for allowed categories, currencies, frequencies and claim stages.

All named actions use POST with options inside `input`. Read actions work with a read token. An optional top-level `id` scopes reports to a policy. Dates are YYYY-MM-DD in the workspace notification timezone (UTC by default). Date ranges include both endpoints.

| Action         | Inputs and result                                                                                                                                               |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `summary`      | Optional `asOf`, `currency`. Active coverage and annual recurring cost by currency, recorded totals, open claims and overdue dates.                             |
| `schedule`     | Optional `asOf`, `currency`, `from`, `to`, `kind` (Premium, Expiry, Maturity, Follow-up). Includes the next unpaid premium and open follow-ups, earliest first. |
| `payments`     | Optional `currency`, `from`, `to` by payment date, newest first.                                                                                                |
| `claims`       | Optional `currency`, `from`, `to` by submission date, `status` by stage or Open/Closed.                                                                         |
| `nominees`     | Optional `search` by name, relationship or policy.                                                                                                              |
| `destinations` | Optional `event` (premium by default, expiry, maturity or claim_follow_up). Returns permitted reminder channels and enablement.                                 |

The four list reports accept `input.limit` (1–100, default 50) and `input.cursor` from `meta.nextCursor`. Each entry carries policy `id` and `version`. Nested entries use their original zero-based array `index`, independent of sorting. Restart a report if its cursor anchor has changed.

Named writes require top-level `id` and observed `version`, returning the updated policy. `record-payment` accepts `due`, `paid`, `amount`, `reference` with defaults from the schedule. `add-claim` requires `title` and `amount`, with optional `date`, `status`, `reference`, `received`, `followUp` and `notes`. `update-payment` and `update-claim` require `index` and a patch. `delete-payment` and `delete-claim` require `index` and top-level `confirmed: true`. `set-nominees` replaces `nominees` with an empty array or an allocation totaling 100%. `archive` and `restore` toggle archiving without changing `notify`. None of these actions initiate transactions or submit claims to third parties.

#### Year-based life policies (1.22.0)

Create or update a Life policy with `start`, `premium`, `termType` (Manual, Maturity or Income), integer `payingYears` and `waitingYears`. Manual is the default for existing records. Single premiums use zero paying years. Recurring premiums require 1–100 paying years. The sum must be 1–120 years. The target anniversary is maturity or the first annual income. Income continues annually until optional expiry. For Maturity, optional `payoutEvery` schedules money back every N years before maturity. `payoutAmount` is the expected amount per payout, independent of `benefit` at maturity. No bonus or investment return is inferred.

Alternatively, `licPlan` accepts `labh-16`, `labh-21`, `labh-25`, `money-back-20`, or `utsav-5` through `utsav-16`. This write-only shortcut expands to the term fields and cannot be combined with them. `priorPayments` skips initial instalments without creating receipts. The server derives `firstDue`, `payUntil` and `maturity` from commencement, with month-end clamping. Logged due dates must match the remaining schedule. Switching to Manual clears the term settings and retains the calculated dates unless replaced.

POST `timeline` requires a top-level policy `id` and accepts `input.asOf`. Returns the calendar phase, term dates, instalment counts, remaining cost at the current premium and upcoming payout. Counts reflect the stored ledger. GET `list` supports `phase` (Paying, Waiting, Income, Upcoming, Matured, Expired, Archived). Schedule adds Waiting, Income and Money-back for the waiting boundary and next projected payout. Destination event keys are `waiting`, `income` and `money_back`.

#### Policy documents (1.23.0)

Each POST action requires the top-level policy `id`. Document writes also require `version` and return the updated policy. Both delete actions require `confirmed: true`. The three permanent categories are Policy documents (default), Renewal receipts and Other. Up to 80 custom categories and 500 documents per policy are supported.

| Action                               | Input and result                                                                                                                                |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `document-categories`                | Empty input. Returns names, counts, permanence and policy versions.                                                                             |
| `documents`                          | Optional `category` and `search`. Returns document metadata with IDs and policy versions. Both lists return all matches and a null next cursor. |
| `view-document`                      | `documentId`. Returns metadata and a relative browser path.                                                                                     |
| `download-document`                  | `documentId` of an upload. Returns metadata plus base64 `data`. The CLI consumes this locally and returns `savedTo` in place of the bytes.      |
| `create-category`, `rename-category` | New `name`, plus existing `category` for rename. Names are unique per policy ignoring case.                                                     |
| `delete-category`                    | `category`. Moves its documents to Other.                                                                                                       |
| `upload-document`                    | `filename`, canonical base64 `data`, optional `name`, `category`, `content_type`. Maximum 10 MiB decoded. Server determines preview type.       |
| `add-link`                           | `name`, HTTPS `url`, optional `category`.                                                                                                       |
| `update-document`                    | `documentId` and at least one of `name`, `category` or `url` (links only).                                                                      |
| `delete-document`                    | `documentId`. Removes the entry and any associated upload.                                                                                      |

Policy CRUD preserves the library. Use document actions to change it. A legacy `document` link appears with ID `legacy` until the first document write assigns a UUID. Re-read the list after that write. File bytes are stored in private `insurance_file` records excluded from generic content reads.

#### Insurance upload parts

CLI 1.25.0 and the matching server support 10 MiB per Insurance file. Version 1.24.0 introduced sequential uploads with a 5 MiB limit. Clients can read the server limit from `inputSchema.properties.chunk.properties.total.maximum` on `upload-document`.

When `upload-document.inputSchema.properties.chunk` is advertised, the CLI and TUI split files above 384 KiB into sequential POSTs to the same action. Older clients and servers can still use a single POST. Each part carries the same policy ID, version and file metadata. Supply canonical base64 `input.data` for that part and `input.chunk` with decoded byte counts `offset` (starting at 0) and `total` (393,217 through 10,485,760). Use exactly 393,216 bytes per part except for the final remainder. Omit `uploadId` on the first request.

HTTP 202 returns `data.{id,version,uploadId,nextOffset}`. Repeat the returned upload ID and use the acknowledged offset for the next part. Pending data expires 15 minutes after the first part and is excluded from policies and exports. Out-of-order parts, changes to metadata or stale versions cannot complete the transfer. Only the final HTTP 200 returns the updated policy and counts as a mutation. Clients must check the policy before restarting an interrupted transfer.

Allow at least 1 MiB per request on the upload route to accommodate 512 KiB of base64 plus JSON metadata. A proxy HTTP 413 without a CLI error envelope maps to `INPUT_TOO_LARGE` (exit 2). No POST is automatically retried.

Backup restore sends a single JSON body. The Next.js proxy buffers up to 15 MiB for the whole request. A 10 MiB file takes about 13.3 MiB of that budget after base64 encoding. A deployment proxy can impose a smaller limit.

### Maintenance

`maintenance` supports private schema-backed CRUD (`list` filters: `status`, `category`, `priority`, `service_type`, `recurring`, `tag`, `search`) and the `log-completion` and `due-schedule` run actions. `log-completion` requires an ID and observed version and accepts optional `completed_at` (`YYYY-MM-DD` or ISO datetime), `cost`, `vendor`, and `notes`; it appends history and updates the task schedule. `due-schedule` accepts optional `limit` and `cursor` in `input` and returns paginated records with a computed `effective_status` and `meta.nextCursor`. CRUD exposes the complete task payload, including history, tags and reminders.

Rain Tracker provides guarded CRUD for `rain-tracker` areas (list filters:
`active`, `search`) and `rain-tracker.entries` readings (list filters:
`area_id`, `source`, `from`, `to`, `search`). Reading dates accept `YYYY-MM-DD`
or ISO datetimes (stored as UTC ISO datetimes), and amounts supplied in `mm`,
`cm`, or `in` are normalized to `mm`. `run analytics` accepts `area_id`,
optional inclusive `from`/`to` bounds (`YYYY-MM-DD` or ISO datetimes), and a
display `unit`; it returns the browser's area analytics. `run settings-get` and
version-checked `run settings-update` expose `defaultUnit` and `chartType`. Area
deletion retains its readings.

Whiteboard supports `list` (filters: `favorite`, `color`, `tag`, `public`, `search`), `get`, `create`, `update`, and `delete` using `whiteboard` records. Payloads include metadata and the serialized canvas `elements`, `app_state`, and `files`. Use `lifeos run whiteboard duplicate <ID>` to create a private copy and `lifeos run whiteboard set-visibility <ID> --input visibility.json --version <version>` with `{"is_public": true}` or `false` to change public visibility. Drawing interactively uses the browser.

### Compass

`compass` exposes task `list` (filters: `status` in `backlog`/`in_progress`/`review`/`done`, `priority` in `p1`–`p5`, `tag`, `search`), `get`, `create`, `update`, and `delete` (`target_date` accepts `YYYY-MM-DD` or ISO datetimes). The task payload includes status, description, priority, target date, tags, links, comments and checklist items; update replaces any supplied array, so retrieve the task first to preserve existing entries. Use `lifeos run compass move <ID> --version <version> --status <status>` (or `--input move.json` with `{"status":"done"}`) and the observed version to move a task between `backlog`, `in_progress`, `review`, and `done`. Writes use the same validation and optimistic concurrency protections as other content resources.

### Wishlist

Wishlist exposes guarded CRUD for `wishlist` (`wishlist_list`) and
`wishlist.items` (`wishlist_item`) under owner `wishlist`:

- `wishlist` supports `list` (filters: `archived`, `occasion`, `currency`,
  `title`), `get`, `create`, `update`, and `delete` (deleting a list unassigns
  `list_id` on linked items). Named actions: `ensure` (idempotent get-or-create
  by case-insensitive title), `get-with-items` (list + items + summary),
  `summary` (optional `list_id`), `settings-get`, and version-checked
  `settings-update`.
- `wishlist.items` supports `list` (filters: `list_id` or `"unassigned"`, `list`
  title, `status` in `wanted`/`purchased`/`archived`, `priority`, `category`,
  `currency`, `recipient`, `store`, `search`), `get`, `create`, `update`, and
  `delete`. `create` and `update` accept either `list_id` or `list_name` with
  optional `create_list_if_missing: true` before storing `list_id`. Named
  actions: version-checked `mark-purchased` (sets `status: "purchased"` and
  `purchased_at`, optional `purchased_price`) and version-checked `move`
  (`list_id`, `null` to unassign, or `list_name` with optional
  `create_list_if_missing`).

### Bookshelf

`bookshelf` (`book`) exposes guarded CRUD (`list`, `get`, `create`, `update`,
`delete`) with `list` filters `status` (`want_to_read`, `reading`,
`completed`, `abandoned`), `tag`, `rating` (`1`–`5`), and `search`
(case-insensitive substring across `title`, `author`, `isbn`, `summary`,
`notes`, and `tags`). `started_at` and `finished_at` accept `YYYY-MM-DD` or
ISO datetimes; `current_page` must not exceed `total_pages`; and omitted
`status` on `create` uses `bookshelfSettings.defaultStatus`. Named actions:
version-checked `update-progress` (`current_page`, optional `total_pages`,
`status`), `settings-get`, and version-checked `settings-update`
(`defaultStatus`, `yearlyGoal`).

### Ideas

`ideas` (`idea`) exposes guarded CRUD (`list`, `get`, `create`, `update`,
`delete`) with `list` filters `status` (`raw`, `exploring`, `archived`),
`priority` (`high`, `medium`, `low`), `category`, `tag` (case-insensitive exact
tag match), `promoted` (`true`/`false`), and `search` (case-insensitive
substring across `title`, `description`, `notes`, `category`, and `tags`).
`promoted_at` accepts `YYYY-MM-DD` or ISO datetimes and defaults to the current
UTC timestamp when `promoted_to_portfolio` is set to `true` without it.

### Reading

`reading` (`reading_item`) exposes guarded CRUD (`list`, `get`, `create`, `update`,
`delete`) with `list` filters `read` (`true`/`false`), `priority` (`high`,
`medium`, `low`), `type`, `tag` (case-insensitive exact tag match), and `search`
(case-insensitive substring across `title`, `source_domain`, `type`, `notes`,
and `tags`). `source_domain` is extracted from `url` when omitted, and
`read_at` accepts `YYYY-MM-DD` or ISO datetimes (defaulting to the current UTC
timestamp when `is_read` is set to `true` without it).

### Reminders

`reminders` supports private CRUD and named actions through the standard v1 dispatcher. List accepts `completed`, `flagged`, `notify` (booleans), `repeat` (none, daily, weekly), `search` (literal, case-insensitive title or notes), and inclusive due bounds `from` and `to` (UTC calendar day or offset timestamp). Cursors bind to the filters.

Create requires `title` and `due_at`. Input timestamps require Z or an explicit offset and are stored in UTC with millisecond precision. The payload accepts notes, recurrence, flag, completion and original due timestamps, `notify` (default false), `alert_offsets_minutes` (1–10 distinct integers 0–10080, default [0]), `repeat_alert_minutes` (1–10080) and `channel_ids` (1–20 distinct IDs). Update preserves omitted fields. Explicit null removes any of the three optional alert preferences, restoring defaults. Removing channel restrictions allows all permitted external channels. Changing due_at resets original_due_at unless explicitly supplied.

| Action           | Access | Input and result                                                                                                                                                |
| ---------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET destinations | read   | Returns global_enabled, module_enabled, optional inbox and permitted channels (id, name, adapter_type, enabled).                                                |
| POST snooze      | write  | Exactly one of minutes (1–10080) or until (future offset timestamp after the deadline). Keeps the original deadline and restarts alerts at the new time.        |
| POST complete    | write  | Optional IANA timezone, defaulting to the notification timezone or UTC. Completes once or advances the original daily/weekly wall time past missed occurrences. |
| POST reopen      | write  | No input fields. Clears completed_at on a completed record.                                                                                                     |

All three POST actions require `id` and the observed `version` alongside `input`. They return the updated record and its next version. Stale versions and invalid state transitions return 409. Use the complete action to advance recurrence. A direct edit of completed_at writes the supplied state.

### Todo

`todo` (`todo`) exposes guarded CRUD (`list`, `get`, `create`, `update`,
`delete`) with `list` filters `completed` (`true`/`false`), `priority`
(`high`/`medium`/`low`), `from`/`to` (inclusive `due_date` bounds), and `search`
(case-insensitive substring across `title` and `notes`). Create and update
accept optional `priority` (`low`, `medium`, or `high`). `due_date` and
`completed_at` accept `YYYY-MM-DD` or ISO datetimes, and setting
`completed: true` without `completed_at` records the current UTC timestamp
automatically.

### Crop History

`crop-history` (`crop_history`) exposes guarded CRUD (`list`, `get`, `create`,
`update`, `delete`) with `list` filters `crop_id` (exact match),
`schedule_period` (exact match), and `search` (case-insensitive substring across
`crop_id`, `schedule_period`, and `notes`).

Create and update accept `source_data` and `summary_data` through `--input`
(the typed flags cover `crop_id`, `schedule_period`, and `notes`). Source data
is keyed by source ID and then field ID; summary data is keyed by field ID.
Values accept numbers, numeric strings, or empty strings, which are stored as
numbers. For example:

```sh
printf '%s\n' '{"crop_id":"cotton","schedule_period":"2025-26","source_data":{"field-a":{"yield":12.5}},"summary_data":{"total":12.5}}' | lifeos create crop-history --input - --format json
```

Updates require the observed record version and can supply only the fields to
change; use `lifeos get crop-history "$record_id" --format json` to retrieve
it before updating.

The `period-lock-status` GET action takes `crop_id` and `schedule_period`
query parameters. The `lock-period` and `unlock-period` POST actions require a
write token, those fields in `input` (via `--input FILE|-` or typed flags
`--crop-id` and `--schedule-period`), and top-level `confirmed: true`. All
three return
`{ crop_id, schedule_period, locked }`. The CLI prompts for confirmation
when the catalog marks an action with `requiresConfirmation`.

A browser or CLI lock applies to the same crop and exact period. Locked periods
reject record creation, update, deletion, and moves into or out of the period
with HTTP 409 (`CONFLICT` for CLI calls). Reads are unaffected.

The `rename-crop` POST action renames a configured crop: `crop_id` identifies
the crop to change, and `new_crop_id` and/or `name` carry the new stable id
and/or display name (typed flags `--crop-id`, `--new-crop-id`, `--name`).
Changing `new_crop_id` migrates every record and period lock to the new id, so
history stays attached — the response reports `crop_id`, `previous_crop_id`,
`name`, `records_updated`, `locks_updated`, `id_changed`, and `name_changed`.
Unknown `crop_id` values return 404 (`RECORD_NOT_FOUND`) and ids owned by
another configured crop return 409 (`CONFLICT`).

### Portfolio, Recurring Expenses, Expense Spaces, EMI Tracker, Lending, Calculators

- `portfolio` (`portfolio_profile`): CRUD (`available_for_hire`, `search` filters) plus idempotent `initialize`. Search matches the name, hero title, sub-headline, bio, skills, social links, projects, experience, and highlights.
- `recurring-expenses` (`recurring_expense`): CRUD (`active`, `cycle`, `category`, `currency`, `auto_post`, `search`) plus `renew`, `undo-renew`, `shift-renewal`, `duplicate`, and `reorder`.
- `expense-spaces` (`expense_space`) and `expense-spaces.entries` (`expense_space_entry`): CRUD, cascade delete, taxonomy/currency guards, `analytics`, and `report-download`. Space list filters: `status` (`active`, `archived`, or `all`), `currency`, and `search`. Entry filters: `space_id`, `category_id`, `subcategory_id`, `payment_method`, `paid_to`, `from`, `to`, and `search`. Space typed flags: `--name`, `--description`, `--currency`, `--number-format`, and `--status`. Entry typed flags: `--space-id`, `--amount`, `--description`, `--paid-to`, `--category-id`, `--subcategory-id`, `--date`, `--payment-method`, `--reference`, `--notes`, and repeatable `--tag`.
- `emi-tracker` (`emi_loan`): CRUD plus `schedule`, `simulate`, `record-payment`, `record-prepayment`, `record-rate-change`, and `export-schedule`. List filters: `status` (`active`, `closed`, `archived`), `interest_type` (`fixed`, `floating`), `category`, and `search` (title, lender, or category). Typed create/update flags: `--title`, `--lender`, `--category`, `--currency`, `--principal`, `--tenure-months`, `--interest-type`, `--rate`, `--monthly-emi`, `--start-date`, `--due-day`, and `--status`. Payment, prepayment, and rate-change actions require the observed record version.
- `lending` (`lending_loan`): CRUD for loans linked to `people`, plus `repay` and `borrowers`. Amounts are integer paise. List filters: `borrower_id`, `status` (`open` or `settled`), and `search` (borrower name or note). Create flags: `--borrower-id`, `--principal`, `--lent-on`, `--due-on`, and `--note`; updates accept `--principal`, `--due-on`, and `--note`. The `repay` action requires the observed record version and JSON input with `amount` and optional `paid_on` and `note`. Listing borrowers and CRUD require the `people` module.
- `calculators` (`calculator_profile`): code-backed discovery `list`/`get` and `calculate` (`create`/`update`/`delete` ineligible). List filters are `category` (`core`, `debt`, `tax`, `returns`, `conversion`, or `utilities`), `enabled` (`true` or `false`), and `search` (ID, name, short name, description, or category ID/name). Use `get` to inspect a calculator's input keys and defaults, then pass values as a JSON file or via standard input:

  ```sh
  lifeos list calculators --filter category core --filter enabled true
  lifeos get calculators sip --format json
  printf '{"monthlyInvestment":"10000","annualReturn":"12","years":"10"}' | lifeos run calculators calculate sip --input -
  ```

### Analytics, Shopping List, AI Usage, Vehicle, Slides, Bills, Warranty

- `analytics` (`metric`): `metrics`-collection CRUD plus `summary`. The `search` filter matches path, module, action, label, and referrer.
- `shopping-list` (`shopping_list`): CRUD plus `duplicate`, `add-item`, `update-item`, `check-item`, and `remove-item`. List filters: `completed` (`true`/`false`) and `search` (title, notes, or item names). Typed flags: `--title`, `--completed`, and `--notes`. Item actions require the observed list version and JSON input via `--input FILE|-`: `add-item` accepts `smart` or `name` (with optional `quantity`, `unit`, and `purchased`); `update-item` accepts `item_id` and the fields to change; `check-item` accepts `item_id` and an optional `purchased` boolean (otherwise it toggles); and `remove-item` accepts `item_id`. Retrieve the list to find item IDs and its current version before editing.
- `ai-usage` (`ai_usage`): CRUD plus `provider-summaries` (masked secrets only), `limits`, and `sync`. List filters: `provider`, `model`, `synced` (`true`/`false`), `from`, `to`, and `search` (provider, model, session label, API key label, or notes). Typed flags: `--provider`, `--model`, `--input-tokens`, `--output-tokens`, `--cache-read-tokens`, `--cache-write-tokens`, `--num-requests`, `--cost`, `--currency`, `--date`, `--bucket-width` (`1d`/`1h`), `--api-key-label`, `--session-label`, `--synced`, and `--notes`. Named action flags: `provider-summaries` accepts `--active-only` (`true`/`false`), `limits` accepts `--provider-id`, and `sync` accepts `--provider-id` and `--days` (`1`–`90`).
- `vehicle` (`vehicle`): CRUD plus embedded entry actions `add-entry`, `update-entry`, and `remove-entry` (`service`/`fuel`/`document`). List filters: `fuel_type` (`petrol`, `diesel`, `electric`, `hybrid`, `cng`, `lpg`, or `other`) and `search` (name, make, model, registration number, or notes). Typed flags: `--name`, `--make`, `--model`, `--year`, `--registration`, `--fuel-type`, `--odometer`, `--odometer-unit`, `--next-service-due`, and `--notes`; use `--input FILE|-` for embedded entries.
- `slides` (`deck`): CRUD (`visibility` synced with `is_public`) plus `link`, `upload`, `download`, and `set-visibility`. The `marp` format requires inline UTF-8 Markdown up to 10 MB in `deck_url` as `data:text/markdown;base64,…`. Upload infers Marp from `.md`, `.markdown` and `.marp`. Download returns the source, including comments. Lists redact inline content and support `format`, `visibility`, `topic`, `tag`, and `search` filters. Topic and tag match exactly; search covers title, description, author, topic, and tags. Typed CLI flags use `--deck-format` (avoiding collision with global `--format table|json`); `link` accepts `--deck-url`, `--deck-format`, and `--embed-enabled`, and `set-visibility` accepts `--visibility`.
- `bills` (`bill`): CRUD, version-checked `move`, and `folders` overview. List filters: `folder_id` (folder ID or `unfiled`), `tag`, `from`, `to`, and `search` (name, description, notes, or tags). Typed flags: `--name`, `--bill-date` (`YYYY-MM-DD` or ISO date-time), `--amount`, `--currency`, `--folder-id`, `--description`, `--notes`, and repeatable `--tag`; use `--input FILE|-` for attachments.
- `bills.folders` (`bill_folder`): CRUD and cycle-safe, version-checked `move`; deleting a folder unfiles its bills. List filters: `parent_id` (folder ID or `root`) and `search` (folder name). Typed flags: `--name`, `--parent-id`, and `--color`.
- `warranty` (`warranty_item`): CRUD (`list` filters: `archived` in `false`/`true`/`all`, `category`, `ownership` in `owned`/`sold`/`retired`, and `search` across name, brand, model, serial number, location, seller, and notes; `delete` ineligible) plus version-checked `archive` and `unarchive`. Typed flags: `--name`, `--category`, `--brand`, `--model`, `--serial-number`, `--seller`, `--location`, `--purchase-date` (`YYYY-MM-DD`), `--purchase-price`, `--order-number`, `--currency`, `--ownership`, and `--notes`.

To move a bill, retrieve its current version and run `lifeos run bills move <ID> --version <VERSION> --input move.json`, where `move.json` contains `{"folder_id":"<FOLDER_ID>"}`. Use `{"folder_id":null}` to unfile it. Folder moves use `lifeos run bills.folders move <ID> --version <VERSION> --input move.json` with `{"parent_id":"<FOLDER_ID>"}` or `{"parent_id":null}` for the root. `lifeos run bills folders` returns the folder overview.

### Binge, Authentication Parity & Expenses Summary

- `binge` (`binge_item`): CRUD (`list` filters: `status` in `to_watch`/`watching`/`completed`/`dropped`, `type` in `movie`/`series`/`documentary`/`anime`, `platform`, `rewatched` in `true`/`false`, and `search`) with typed flags (`--title`, `--type`, `--status`, `--rating`, `--genre`, `--platform`, `--year`, `--poster-url`, `--recommended-by`, `--rewatched`, `--rewatch-count`, `--current-season`, `--current-episode`, `--total-seasons`, `--notes`) and `--input`, plus a read-mode `summary` action: status counts, per-type counts, average rating, and `next_up` (the most recently queued `to_watch` title).
- `GET /api/cli/v1/session` and `GET /api/cli/v1/capabilities` enforce the same bearer extraction rules as `/api/cli/v1/resources/*` (cookies, browser JWTs, and mixed credentials are rejected with `401 INVALID_TOKEN`).
- `lifeos run expenses summary` aggregates categories canonically via `canonicalExpenseCategory` to match the web Analytics and Budgets views.

Blog supports exact `slug` filtering, the versioned `restore` action (archived to draft), and the versioned `set-visibility` action with strict input `{"public": boolean}`. Visibility does not change publication status. Markdown file import and body-only export are local client operations; the wire field remains `content`.

## Notes

The private `notes` resource supports GET `list` (optional literal,
case-insensitive `search` over name and body and exact `tag`, plus standard
cursor and limit) and GET `get` by ID. Both exclude trash and omit file
contents and previous revisions.

POST `create` takes a unique `name` (1–120 characters, ignoring case and
surrounding whitespace) and optional Markdown `body` (up to 60,000 characters),
`tags` (up to 20 strings), `pinned` and `dashboard` booleans. POST `update`
accepts a nonempty subset. POST `append` accepts `{"text":"a new paragraph"}`
as input, adding a blank line after existing content. Both edits require the
record ID and observed version. A stale version or duplicate name (including
trash) returns 409 CONFLICT. File management, history and trash are available
in the browser at `/admin/notes`.

## Journal

`journal` (`journal_entry`) exposes private, versioned CRUD (`list`, `get`,
`create`, `update`, and `delete`) backed by the generic content adapter and
`JournalSchema`.

- Required create fields: `date` (`YYYY-MM-DD`) and `body` (1–50,000 trimmed
  characters).
- Optional fields: `title` (max 160 chars), `kind` (`Daily`, `Memory`,
  `Reflection`, `Gratitude`, `Win`, `Dream`), nullable `mood` (`Great`, `Good`,
  `Okay`, `Low`, `Rough`), `place` (max 120 chars), `tags` (up to 12 strings),
  `starred` (boolean), and nullable `photo` (JPEG data URL, max 1,500,000
  chars).
- `list` currently exposes no server-side filters and projects `id`,
  `payload.date`, `payload.kind`, `payload.title`, `payload.mood`, and
  `payload.starred`.
- Updates and deletes require the observed `version`; stale versions return
  `409 CONFLICT`.
