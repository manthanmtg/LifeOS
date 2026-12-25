# Reminders

Reminders is an admin-only module for scheduled tasks, snoozing, repeats, and optional notification alerts. The calendar filters reminders by local day; the dashboard widget shows the pending count and earliest pending reminder. See [user guidance](info.md) for alert setup and delivery behavior.

## Data contract

Records use the `reminder` discriminator in the `content` collection. The strict [`ReminderSchema`](../../lib/schemas.ts) validates the payload:

| Field                   | Meaning                                                                                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `title`, `notes`        | Required title (1–180 characters) and optional notes (up to 2,000 characters; defaults to empty).                                                                  |
| `due_at`                | Due instant as an ISO datetime with millisecond precision.                                                                                                         |
| `original_due_at`       | Nullable original due instant, retained while an occurrence is snoozed.                                                                                            |
| `repeat`                | `none`, `daily`, or `weekly`; defaults to `none`.                                                                                                                  |
| `flagged`, `notify`     | Flag and notification preferences, both false by default.                                                                                                          |
| `alert_offsets_minutes` | Optional unique offsets from zero to one week before the due time, with at most ten entries. Zero means at the due time; omitted offsets preserve due-only alerts. |
| `repeat_alert_minutes`  | Optional follow-up interval from one minute to one week.                                                                                                           |
| `channel_ids`           | Optional list of 1–20 unique notification channel Object IDs.                                                                                                      |
| `completed_at`          | Nullable completion instant.                                                                                                                                       |

Completing a one-time reminder sets `completed_at`; completing a daily or weekly reminder advances to the next future occurrence at the original local time. Snoozing changes the current due time while retaining the original schedule for the next repeat. The scheduling helpers are in [schedule.ts](schedule.ts).

## API and widget

The admin view reads `GET /api/content?module_type=reminder` and creates, updates, or deletes records through `/api/content` and `/api/content/[id]`. For example, an authenticated session can fetch the list with:

```sh
curl -b "lifeos_token=$LIFEOS_TOKEN" 'http://localhost:3091/api/content?module_type=reminder'
```

The widget fetches `/api/widgets/summary?module_type=reminder`, which returns a compact pending count and the earliest pending reminder rather than the full collection. Notification delivery also requires notification settings and a running worker; see [user guidance](info.md).
