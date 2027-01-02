# Reminders

Reminders is an admin-only module for scheduled tasks, snoozing, daily/weekly repeats, and optional notification alerts. It is registered in [`src/registry.ts`](../../registry.ts) with `contentType: "reminder"`, `adminOnly: true`, `defaultPublic: false`, and icon `BellRing`. See [user guidance](info.md) for alert setup and delivery behavior.

## Data contract

Records use the `reminder` discriminator in the shared MongoDB `content` collection (the LifeOS Discriminator Pattern). The strict [`ReminderSchema`](../../lib/schemas.ts) validates `payload`:

| Field                   | Type / Constraints                                                                                                                                                   | Default  |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `title`                 | Trimmed string, 1–180 characters                                                                                                                                     | —        |
| `notes`                 | Trimmed string, up to 2,000 characters                                                                                                                               | `""`     |
| `due_at`                | ISO datetime with millisecond precision (`z.iso.datetime({ precision: 3 })`)                                                                                         | —        |
| `original_due_at`       | Nullable ISO datetime with millisecond precision, retained while an occurrence is snoozed                                                                            | `null`   |
| `repeat`                | `"none" \| "daily" \| "weekly"`                                                                                                                                      | `"none"` |
| `flagged`               | Boolean                                                                                                                                                              | `false`  |
| `notify`                | Boolean enabling alert delivery                                                                                                                                      | `false`  |
| `alert_offsets_minutes` | Optional array of 1–10 unique integers from `0` to `10080` (`MAX_ALERT_MINUTES`, 7 days). `0` means at the due time; omitted offsets preserve legacy due-only alerts | —        |
| `repeat_alert_minutes`  | Optional integer from `1` to `10080` (`MAX_ALERT_MINUTES`) for follow-up alerts until completion                                                                     | —        |
| `channel_ids`           | Optional array of 1–20 unique lowercased MongoDB Object IDs restricting notification destinations                                                                    | —        |
| `completed_at`          | Nullable ISO datetime with millisecond precision                                                                                                                     | `null`   |

## File map

| File              | Responsibility                                                                                      |
| ----------------- | --------------------------------------------------------------------------------------------------- |
| `AdminView.tsx`   | Tabbed list (`All`, `Today`, `Flagged`, `Completed`), search, `?reminder=<id>` deep-link view, CRUD |
| `Editor.tsx`      | Create/edit dialog with quick schedule shortcuts (`In 15 min`, `In 1 hour`, `Tomorrow, 9 AM`)       |
| `AlertFields.tsx` | Advance offset presets, custom alert inputs, follow-up interval, and `ModuleChannels` picker        |
| `Calendar.tsx`    | Month grid that filters reminders by local day and marks days with pending reminders                |
| `NextUp.tsx`      | Spotlight card for the earliest upcoming (non-overdue) pending reminder                             |
| `ReminderRow.tsx` | Row UI with complete/reopen, flag toggle, quick snooze, edit, and delete actions                    |
| `Widget.tsx`      | Dashboard Bento Grid tile backed by `/api/widgets/summary?module_type=reminder`                     |
| `schedule.ts`     | Local/UTC formatting, snoozing, and DST-safe recurrence helpers                                     |
| `alerts.ts`       | `MAX_ALERT_MINUTES`, `MAX_ALERT_TIMES`, `duration()`, and `alertSummary()`                          |
| `info.md`         | End-user documentation served through `/api/module-info/reminders`                                  |

## Scheduling & admin view behavior

- Completing a one-time reminder sets `completed_at`. Completing a `daily` or `weekly` reminder advances to the next future occurrence at the original local time (`toggleComplete` in the browser; `completeReminderInZone` for explicit IANA time zones in the CLI, preserving earlier wall times across DST transitions).
- Snoozing updates `due_at` and preserves `original_due_at` so the next repeat stays anchored to the original schedule.
- `AdminView.tsx` refreshes its clock every 15 seconds to move newly due items into the **Overdue** group and listens for the `lifeos-reminders-changed` window event (dispatched by [`src/components/notifications/Inbox.tsx`](../../components/notifications/Inbox.tsx) when an inbox alert is completed or snoozed).
- Opening `/admin/reminders?reminder=<id>` isolates the linked reminder for quick completion, snoozing, or editing.

## API and widget

`AdminView.tsx` reads `GET /api/content?module_type=reminder` and mutates records via `/api/content` (`POST`) and `/api/content/[id]` (`PUT`, `DELETE`):

```sh
curl -b "lifeos_token=$LIFEOS_TOKEN" 'http://localhost:3091/api/content?module_type=reminder'
```

The Bento Grid widget ([`Widget.tsx`](Widget.tsx)) fetches `GET /api/widgets/summary?module_type=reminder`, which returns:

```json
{
  "success": true,
  "data": {
    "count": 2,
    "first": { "title": "Call home", "due_at": "2027-01-02T14:00:00.000Z" }
  }
}
```

The widget displays the pending count and highlights the earliest pending reminder:

- When `first.due_at <= Date.now()`, it prefixes the subtext with `Overdue · ` and switches the `WidgetHighlight` variant from `accent` to `warning`.
- When there are no pending reminders, it renders a `success` state (`No upcoming reminders`).
- When the summary request fails, it renders a `warning` fallback (`Unable to load reminders summary`).

Notification delivery also requires notification settings and a running worker; see [user guidance](info.md).

## CLI (`lifeos reminders`)

The CLI catalog ([`src/lib/cli/catalog.ts`](../../lib/cli/catalog.ts)) and adapter ([`src/lib/cli/adapters/reminders.ts`](../../lib/cli/adapters/reminders.ts)) expose CRUD commands plus named `run` actions. Supply ISO timestamps with `Z` or a UTC offset; partial updates preserve omitted fields instead of applying Zod defaults.

- **List filters**: `completed`, `flagged`, `notify`, `repeat` (`none` \| `daily` \| `weekly`), `from`, `to` (inclusive `YYYY-MM-DD` or timestamp with offset), and `search` (case-insensitive literal match on `title`/`notes`, up to 180 characters).
- **Run actions**: `destinations` (read), `complete` (optional `timezone`), `snooze` (either `minutes` or `until`), and `reopen` (empty input).

```sh
# Create a reminder with advance + due-time alerts and 5-minute follow-ups
lifeos create reminders --title "Call home" --due-at 2030-06-12T09:00+05:30 \
  --notify true --alert-offset-minutes 10 0 --repeat-alert-minutes 5

# Inspect allowed channels and inbox settings
lifeos run reminders destinations

# Complete (advancing repeating schedules in an IANA zone), snooze, or reopen
lifeos run reminders complete "$id" --version "$version" --timezone Asia/Kolkata
lifeos run reminders snooze "$id" --version "$version" --minutes 10
lifeos run reminders reopen "$id" --version "$version"
```
