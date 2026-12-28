# Notification Components (`src/components/notifications`)

Shared client-side UI for LifeOS notifications: the admin inbox provider, trigger button, and slide-over dialog; the per-record delivery channel selector; and the relative-date offset picker used in forms and notification settings.

Shared types and constants live in [`src/lib/notifications/contracts.ts`](../../lib/notifications/contracts.ts), source/provider labels in [`src/lib/notifications/catalog.ts`](../../lib/notifications/catalog.ts), and button/timestamp helpers in [`src/components/settings/notifications/controls.tsx`](../settings/notifications/controls.tsx).

## File Map

| File                                 | Exports                          | Responsibility                                                                                              |
| ------------------------------------ | -------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `Inbox.tsx`                          | `InboxProvider`, `InboxButton`   | Polls unread counts, manages inbox dialog state, and dispatches read/unread/snooze/complete/dismiss actions |
| `ModuleChannels.tsx`                 | `ModuleChannels`                 | Expandable destination summary and optional per-item channel allowlist picker backed by active routes       |
| `RelativeDateNotificationFields.tsx` | `RelativeDateNotificationFields` | Toggle, preset day-offset checkboxes, and custom `0..365` day offset input for date-based alerts            |

## Architecture & Data Flow

```mermaid
flowchart LR
  Layout["src/app/admin/layout.tsx"] --> Provider["InboxProvider"]
  Header["AdminHeader.tsx"] --> Button["InboxButton"]
  Sidebar["AdminSidebar.tsx"] --> Button
  Provider --> InboxAPI["GET / PATCH /api/notifications/inbox"]
  Modules["Module editors & dialogs"] --> Channels["ModuleChannels"]
  Modules --> Offsets["RelativeDateNotificationFields"]
  Channels --> ChannelsAPI["GET /api/notifications/channels"]
```

## Components

### `InboxProvider` & `InboxButton` (`Inbox.tsx`)

- **`InboxProvider`** wraps the authenticated shell in [`src/app/admin/layout.tsx`](../../app/admin/layout.tsx):
  - Polls `GET /api/notifications/inbox?view=count` every **30 s** while the inbox dialog is closed and `document.hidden` is false, and refreshes on `visibilitychange`.
  - Uses `AbortController` to cancel in-flight polls on unmount or dialog open.
  - Mounts an internal `InboxPanel` inside `Dialog` (`max-h-[88dvh] max-w-xl`) when open.
- **`InboxButton`** reads `{ open, count }` from `InboxContext`:
  - Renders `BellRing` with an accent indicator when `count > 0`, otherwise `Bell`.
  - Props: `mobile?: boolean` (compact `size-12` dot indicator) and `collapsed?: boolean` (icon + dot when sidebar is collapsed).
  - Caps the expanded badge label at `"99+"`.
- **`InboxPanel` behavior**:
  - Tabs: `All` (`view=all`) and `Unread` (`view=unread`), with cursor pagination (`Load older notifications` via `page.next`) and a `Refresh inbox` action.
  - Dispatches `PATCH /api/notifications/inbox` with `{ action, id, zone }` where `zone` is the browser IANA timezone and `action` is one of `"read"`, `"unread"`, `"dismiss"`, `"snooze"`, `"complete"`, or `"read_all"` (`InboxAction`).
  - `Complete` is rendered only when `!item.resolved && item.module_type === "reminder"`; `Snooze 10 min` is rendered whenever `!item.resolved`. Both dispatch `window.dispatchEvent(new Event("lifeos-reminders-changed"))` on success.
  - Displays an inline conflict message on HTTP `409` and a `role="alert"` error message on other failures.
  - Footer notes the **90-day** retention window and links to `/admin/settings?tab=notifications`.

### `ModuleChannels` (`ModuleChannels.tsx`)

Displays resolved delivery destinations for a notification source and optionally lets an editor restrict a record to specific channels.

| Prop          | Type                      | Notes                                                                                                     |
| ------------- | ------------------------- | --------------------------------------------------------------------------------------------------------- |
| `source`      | `SourceId`                | Required module source identifier from `sourceCatalog`                                                    |
| `event`       | `string`                  | Optional event key appended as `&event=<event>`                                                           |
| `showSummary` | `boolean`                 | Fetches on mount and shows a collapsed status summary (`false` fetches lazily on expand)                  |
| `ids`         | `string[]`                | Selected channel IDs (must be paired with `onChange`; omitted together for read-only destination preview) |
| `onChange`    | `(ids: string[]) => void` | Receives updated channel IDs; empty array means "use all module channels"                                 |

Key behavior:

- Fetches `GET /api/notifications/channels?source=<source>[&event=<event>]` (`cache: "no-store"`), aborting stale requests and exposing an inline `Retry` button on failure.
- Reports paused module delivery (`!data.module_enabled`), paused global delivery (`!data.global_enabled`), or unmatched destinations (`!destinations.length`).
- When `showSummary` is `true` and collapsed, shows a compact shimmer bar while loading, collapses more than 2 active destinations to `"Will send to N destinations."`, and highlights issues with a `warning` alert icon.
- When editable (`onChange` provided), disables unchecking the last selected channel (`ids.length === 1`), caps selection at **20** channels, warns if any selected ID is no longer available for the module, and provides a `Use all module channels` reset button.

### `RelativeDateNotificationFields` (`RelativeDateNotificationFields.tsx`)

Controlled field group for configuring day-based offsets before a recurring or dated event.

| Prop              | Type                              | Notes                                                               |
| ----------------- | --------------------------------- | ------------------------------------------------------------------- |
| `enabled`         | `boolean`                         | Master toggle; enabling with no offsets automatically selects `[1]` |
| `offsetsDays`     | `number[]`                        | Normalized via `normalizeNotificationOffsetsDays`                   |
| `disabled`        | `boolean`                         | Disables the entire control group (`false` by default)              |
| `eventLabel`      | `string`                          | Used in `"Notify of <label>"` and `"<label> day"` (offset `0`)      |
| `onEnabledChange` | `(enabled: boolean) => void`      | Called when the master checkbox changes                             |
| `onOffsetsChange` | `(offsetsDays: number[]) => void` | Called with deduplicated, sorted offsets                            |

- Renders preset checkboxes for `NOTIFICATION_OFFSET_PRESETS`: `[0, 1, 2, 3, 7, 14, 30]` days.
- Accepts custom integer offsets in `0..365` (invalid values are ignored silently).
- Normalization rules in [`normalizeNotificationOffsetsDays`](../../lib/notifications/preferences.ts) deduplicate, keep integers in `0..365`, sort ascending, cap at **10** entries, and fall back to `[1]` (`DEFAULT_RECURRING_NOTIFICATION_OFFSETS`) if empty.

## Example Usage

```tsx
import { ModuleChannels } from "@/components/notifications/ModuleChannels";
import { RelativeDateNotificationFields } from "@/components/notifications/RelativeDateNotificationFields";

<RelativeDateNotificationFields
  enabled={notifyEnabled}
  offsetsDays={offsetsDays}
  eventLabel="Renewal"
  onEnabledChange={setNotifyEnabled}
  onOffsetsChange={setOffsetsDays}
/>

<ModuleChannels
  source="recurring_expense"
  event="renewal"
  showSummary
  ids={channelIds}
  onChange={setChannelIds}
/>
```

## Consumers

- **Inbox**: `src/app/admin/layout.tsx` (`InboxProvider`), `src/components/shell/AdminHeader.tsx`, `src/components/shell/AdminSidebar.tsx` (`InboxButton`).
- **ModuleChannels**: `recurring-expenses`, `people`, `health`, `warranty`, `insurance`, `maintenance`, `reminders`, and `wishlist`.
- **RelativeDateNotificationFields**: `src/modules/people/components/PersonForm.tsx` and `src/modules/people/components/PeopleNotificationSettingsDialog.tsx`.

## Tests

Run the focused unit tests for this directory:

```bash
NODE_ENV=test pnpm vitest run src/components/notifications
```
