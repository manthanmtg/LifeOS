# Settings Components (`src/components/settings`)

Client-side panels rendered by [`src/app/admin/settings/page.tsx`](../../app/admin/settings/page.tsx) for build metadata, CLI personal access tokens, scheduled Telegram backups, and notification delivery configuration. Shared notification UI primitives (`card`, `btn`, `primary`, `field`, `linkBtn`, `muted`, `heading`, `Toggle`, `timestamp`) live in [`notifications/controls.tsx`](./notifications/controls.tsx) and are also reused by [`Inbox.tsx`](../notifications/Inbox.tsx).

## File Map

| File                           | Exports                                                                                           | Responsibility                                                                                                                                                                    |
| ------------------------------ | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AboutSettingsTab.tsx`         | `AboutSettingsTab`                                                                                | Displays app version, commit revision, deployment time (formatted in the browser timezone), environment, provider, branch, deployment ID, and UTC source timestamp                |
| `CliAccessSettings.tsx`        | `CliAccessSettings`                                                                               | Named PAT lifecycle manager (`list` / `create` / `rotate` / `revoke` / `delete`), one-time token reveal, CLI install/login snippets, and lifecycle help modal                     |
| `NotificationSettingsTab.tsx`  | `NotificationSettingsTab`                                                                         | Orchestrates notification overview loading, global enable/pause, private inbox toggle, delivery schedule editor, due-reminder preview, manual dispatch, and worker health polling |
| `backups/ScheduledBackups.tsx` | `ScheduledBackups`                                                                                | Configures daily/weekly/monthly unencrypted JSON backup delivery to a Telegram channel, manual sends, background polling, and 90-day delivery history                             |
| `notifications/controls.tsx`   | `card`, `btn`, `primary`, `field`, `muted`, `heading`, `linkBtn`, `Toggle`, `timestamp`, `Mutate` | Shared styling tokens, accessible switch control, timestamp formatter, and mutation callback contract                                                                             |
| `notifications/Activity.tsx`   | `Status`, `Preview`, `Activity`                                                                   | Status pill renderer, due-reminder preview list (up to 100 items), and filterable 90-day delivery history                                                                         |
| `notifications/Channels.tsx`   | `Channels`                                                                                        | Encryption key setup and CRUD/test actions for Telegram, Discord, and Slack notification channels                                                                                 |
| `notifications/Routes.tsx`     | `Routes`                                                                                          | Searchable per-module notification routing rows with enable toggles, inbox/channel allowlists, and embedded timing controls                                                       |
| `notifications/Timing.tsx`     | `Timing`                                                                                          | Per-source calendar delivery time, lead-day offsets, weekdays, usage threshold slider (`1..100%`), digest grouping, and per-event urgency/channel overrides                       |

## Architecture & Data Flow

```mermaid
flowchart LR
  Page["src/app/admin/settings/page.tsx"] --> About["AboutSettingsTab"]
  Page --> Cli["CliAccessSettings"]
  Page --> Backups["ScheduledBackups"]
  Page --> Notifs["NotificationSettingsTab"]
  Notifs --> Channels["notifications/Channels"]
  Notifs --> Routes["notifications/Routes"]
  Notifs --> Activity["notifications/Activity (Preview, Activity)"]
  Routes --> Timing["notifications/Timing"]
  Channels --> Controls["notifications/controls"]
  Routes --> Controls
  Timing --> Controls
  Activity --> Controls
  Inbox["src/components/notifications/Inbox.tsx"] --> Controls
  Cli --> CliAPI["/api/admin/cli-token/* & /api/cli/install-info"]
  Backups --> BackupAPI["/api/backups"]
  Notifs --> NotifAPI["/api/notifications/*"]
```

## Components

### `AboutSettingsTab` (`AboutSettingsTab.tsx`)

Reads build metadata from [`src/lib/build-info.ts`](../../lib/build-info.ts) (`APP_BUILD_INFO`) with injectable props for deterministic testing:

- `buildInfo?: AppBuildInfo` — defaults to `APP_BUILD_INFO`.
- `formatDeploymentTime?: typeof formatBrowserDeploymentTime` — formats `deployedAt` in the browser locale/timezone inside a microtask to avoid SSR hydration mismatches.
- `getTimeZone?: typeof getBrowserTimeZone` — resolves the browser timezone label after mount.

Omits any detail whose formatted value equals `UNAVAILABLE`. Renders a `SkeletonBlock` placeholder (`role="status"`) for `Deployed (build time)` until client formatting completes.

### `CliAccessSettings` (`CliAccessSettings.tsx`)

Manages named personal access tokens for the `lifeos` CLI using `cache: "no-store"` requests:

- **Feature gate**: Returns `null` when `GET /api/admin/cli-token` responds with HTTP `404`.
- **Lifecycle endpoints**:
  - `GET /api/admin/cli-token` — loads token metadata (`absent` | `active` | `expired` | `revoked`).
  - `POST /api/admin/cli-token` — creates a token with `{ name, mode: "read" | "write", lifetimeDays: 30 | 90 }` (capped at **10** tokens total).
  - `POST /api/admin/cli-token/:tokenId/rotate` — rotates secret in place with `{ lifetimeDays }`.
  - `POST /api/admin/cli-token/:tokenId/revoke` — immediately invalidates the token while keeping its row for audit.
  - `DELETE /api/admin/cli-token/:tokenId` — permanently removes a non-active row to free capacity.
  - `GET /api/cli/install-info` — public endpoint supplying version, wheel URL, SHA-256 digest, and install commands.
- **Security invariants**: One-time plaintext tokens are held only in React state, cleared on hide, revoke, or unmount, and never stored in `localStorage`, URLs, logs, or analytics. HTTP `409` responses reload server state and surface the server's conflict message.
- **Device flow & help**: Links to `/admin/cli/device` for `lifeos auth login --device` approval and opens a portaled lifecycle modal (`Escape` and backdrop dismiss) covering install, update, verify, and uninstall commands.

### `ScheduledBackups` (`backups/ScheduledBackups.tsx`)

Backed by `/api/backups` (`Overview` and `Schedule` types from [`src/lib/backups/schedule.ts`](../../lib/backups/schedule.ts)):

- Supports `daily`, `weekly` (weekday `0..6`), and `monthly` (day `1..31`, using the last day of shorter months) schedules in an explicit IANA timezone, plus a `silent` Telegram delivery flag.
- Displays a prominent warning that backup files are **unencrypted** (credentials and sharing tokens are excluded).
- Saves schedules with `PUT /api/backups` (`{ schedule, revision }`) and triggers immediate sends with `POST /api/backups` (`{ action: "manual", revision }`) after browser confirmation.
- Polls `GET /api/backups` every **3 s** while `data.busy` is `true`, and flags interrupted runs when `data.interrupted` is set.
- Expands the latest **20** attempts from the past **90 days** via `View history`.

### `NotificationSettingsTab` & `notifications/*`

Coordinates notification delivery via `/api/notifications/*` using contracts from [`src/lib/notifications/contracts.ts`](../../lib/notifications/contracts.ts), source/provider metadata from [`src/lib/notifications/catalog.ts`](../../lib/notifications/catalog.ts), and timezone validation from [`src/lib/notifications/time.ts`](../../lib/notifications/time.ts):

- **`NotificationSettingsTab.tsx`**: Loads `GET /api/notifications/overview`, polls `GET /api/notifications/dispatch` every **30 s** (while the tab is visible) for worker health (marks stale after **120 s**), toggles global delivery and the 90-day private inbox, edits schedule/quiet hours/catch-up window (`1..168` hours)/app origin (`PUT /api/notifications/settings`), previews due items (`GET /api/notifications/preview`), and runs bounded manual dispatch (`POST /api/notifications/dispatch`, up to 10 items).
- **`notifications/Channels.tsx`**: Prompts for `POST /api/notifications/encryption-key` when `encryption_ready` is false. Otherwise manages Telegram (`bot_token` + `chat_id`), Slack (`webhook_url`), and Discord (`webhook_url`) connections (`POST /api/notifications/channels`, `PUT/DELETE /api/notifications/channels/:id`, `POST /api/notifications/channels/:id/test`). New channels start paused and send a test message on creation or credential change.
- **`notifications/Routes.tsx`**: Filters the **20** cataloged module sources (disabled modules lock their toggle and link to `/admin/settings?tab=modules`). Each expanded row edits inbox inclusion, channel allowlists (or all active/future channels), and embeds `Timing`.
- **`notifications/Timing.tsx`**: Edits per-source `deliveryTime`, lead-day offsets (up to **10** unique integers in `0..365`), routine `weekdays` (minimum 1 day), budget/AI usage threshold slider (`1..100%`), digest grouping, and per-event `enabled`, `urgent` (bypasses quiet hours), and narrowed `channel_ids` rules.
- **`notifications/Activity.tsx`**: Renders `Preview` (up to 100 due items, surfacing failed sources and skipped invalid records) and `Activity` (90-day delivery counts plus the latest 20 deliveries filterable by `all`, `sent`, `issues`, and `pending`).
- **`notifications/controls.tsx`**: Exports shared Tailwind class tokens, the accessible `Toggle` switch (`role="switch"`), `timestamp()` formatter, and the `Mutate` callback signature `(path, method, body, success) => Promise<boolean>`.

## Example Usage

```tsx
import { AboutSettingsTab } from "@/components/settings/AboutSettingsTab";
import { CliAccessSettings } from "@/components/settings/CliAccessSettings";
import { NotificationSettingsTab } from "@/components/settings/NotificationSettingsTab";
import { ScheduledBackups } from "@/components/settings/backups/ScheduledBackups";

<AboutSettingsTab />
<CliAccessSettings />
<NotificationSettingsTab />
<ScheduledBackups />
```

## Consumers

- [`src/app/admin/settings/page.tsx`](../../app/admin/settings/page.tsx) — mounts all four top-level settings panels.
- [`src/components/notifications/Inbox.tsx`](../notifications/Inbox.tsx) — imports `btn`, `linkBtn`, and `timestamp` from `notifications/controls.tsx`.

## Tests

Run the focused unit tests for this directory:

```bash
NODE_ENV=test pnpm vitest run src/components/settings
```
