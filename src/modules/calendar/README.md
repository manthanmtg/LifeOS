# Calendar

Calendar is an admin-only module for planning private events alongside open task deadlines (`todo`) and active reminders (`reminder`). It uses the LifeOS discriminator pattern under `contentType: "calendar_event"` and renders on the admin Bento Grid via a compact dashboard widget. There is no `PublicView.tsx`. See [user guidance](info.md) for in-app usage notes.

## Registry Metadata

Registered in [`src/registry.ts`](../../registry.ts) under slug `calendar`:

| Property        | Value                                                  |
| --------------- | ------------------------------------------------------ |
| `name`          | `Calendar`                                             |
| `icon`          | `CalendarDays`                                         |
| `adminOnly`     | `true`                                                 |
| `defaultPublic` | `false`                                                |
| `contentType`   | `calendar_event`                                       |
| `tags`          | `calendar`, `schedule`, `events`, `agenda`, `planning` |

## Data Schema

Records live in the `content` collection with `module_type: "calendar_event"`. Payloads are validated by the strict [`CalendarEventSchema`](../../lib/schemas.ts) registered in `SchemaRegistry`:

| Field      | Type & Constraints                                                              | Default |
| ---------- | ------------------------------------------------------------------------------- | ------- |
| `title`    | Trimmed string, 1–180 characters                                                | —       |
| `date`     | `CalendarDateSchema` (`YYYY-MM-DD`, `>= "0001-01-01"`), inclusive start date    | —       |
| `end_date` | `CalendarDateSchema` (`YYYY-MM-DD`), inclusive end date (`>= date`)             | —       |
| `start`    | Local clock time (`HH:mm`, `z.iso.time({ precision: -1 })`) or `null` (all-day) | —       |
| `end`      | Local clock time (`HH:mm`, `z.iso.time({ precision: -1 })`) or `null` (all-day) | —       |
| `location` | Trimmed string, max 250 characters                                              | `""`    |
| `notes`    | Trimmed string, max 2,000 characters                                            | `""`    |

**Range invariant**: `end_date >= date`, and either both `start` and `end` are `null` (all-day) or both are provided with `end > start` when `date === end_date`. Overnight multi-day spans (for example, `21:30` to `07:00` across two dates) are valid.

## Architecture & Module Files

```mermaid
flowchart LR
  System["/api/system"] -->|"disabled modules"| Admin["AdminView.tsx"]
  Events["/api/content?module_type=calendar_event&view=calendar"] --> Admin
  Tasks["/api/content?module_type=todo&view=calendar"] --> Admin
  Reminders["/api/content?module_type=reminder&view=calendar"] --> Admin
  Admin --> Schedule["schedule.ts"]
  Admin --> List["ScheduleList.tsx (ScheduleList & DayPanel)"]
  Admin --> Editor["EventEditor.tsx"]
  List --> Landscape["DayLandscape.tsx"]
  Summary["/api/widgets/summary?module_type=calendar_event"] --> Widget["Widget.tsx"]
```

| File                                   | Role                                                                                                                                     |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| [`AdminView.tsx`](AdminView.tsx)       | Month and Agenda views, keyboard arrow navigation, `?date=YYYY-MM-DD` initial selection, source toggles, 5 s polling, manual refresh     |
| [`ScheduleList.tsx`](ScheduleList.tsx) | `sources` palette/icon map, `ScheduleList` rows (linking tasks to `/admin/todo` and reminders to `/admin/reminders`), and `DayPanel`     |
| [`EventEditor.tsx`](EventEditor.tsx)   | Create, edit, and delete modal (`Dialog` + `ConfirmDialog`) targeting `/api/content` and `/api/content/[id]`                             |
| [`DayLandscape.tsx`](DayLandscape.tsx) | Decorative theme-aware SVG alpine banner rendered inside `DayPanel`                                                                      |
| [`schedule.ts`](schedule.ts)           | Pure helpers: `monthStart`, `monthDays`, `formatDay`, `eventEntry`, `taskEntry`, `reminderEntry`, `byDate`, `groupDays`, and `timeRange` |
| [`Widget.tsx`](Widget.tsx)             | Bento Grid tile (`WidgetCard` with `href="/admin/calendar"`, `WidgetStat` + `WidgetHighlight`) counting today's `calendar_event` items   |
| [`info.md`](info.md)                   | End-user guidance displayed inside the admin shell                                                                                       |
| [`__tests__/`](__tests__)              | Unit tests ([`schedule.test.ts`](__tests__/schedule.test.ts)) and polling/draft tests ([`refresh.test.tsx`](__tests__/refresh.test.tsx)) |

## Key Features

- **Multi-source schedule**: Merges private events with incomplete `todo` deadlines and uncompleted `reminder` occurrences when those modules are enabled in `/api/system` (`getDisabledModules`). Users can toggle `Events`, `Tasks`, and `Reminders` independently.
- **Month & Agenda views**: Month renders full Monday–Sunday weeks (omitting spillover dates outside the 4-digit year range) with arrow-key navigation (`ArrowUp`/`ArrowDown` by week, `ArrowLeft`/`ArrowRight` by day). Agenda lists days in the active month that have visible entries.
- **Live refresh safety**: Polls every 5 seconds while the tab is visible, pauses when hidden, refreshes on `visibilitychange`, caches enabled sources between poll ticks, and aborts in-flight reads after saving or deleting an event so stale responses cannot overwrite recent edits.
- **Multi-day labeling**: `groupDays` expands spans only across the visible grid days, and `timeRange` formats timed multi-day events as `From HH:mm` (first day), `All day` (middle days), and `Until HH:mm` (last day).

## API & Privacy Contract

Calendar events are strictly private:

- Unauthenticated `GET /api/content?module_type=calendar_event` and `GET /api/content/[id]` return `401 Unauthorized`.
- `POST`, `PUT`, and `PATCH` requests that set `is_public: true` are rejected with `400` (`"Calendar events are private."`).
- Admin `GET /api/content?module_type=todo&view=calendar` and `GET /api/content?module_type=reminder&view=calendar` return compact projections (`payload.title` plus `payload.due_date` or `payload.due_at`) for incomplete records only.
- `GET /api/widgets/summary?module_type=calendar_event` accepts an optional `?zone=<IANA>` parameter (validated and defaulting to `UTC`), returning `{ count, first }` where `count` covers events overlapping today and `first` is the earliest event with `end_date >= today`.

### Example Usage

```sh
# List private calendar events (requires authenticated admin cookie)
curl -b "lifeos_token=$LIFEOS_TOKEN" \
  'http://localhost:3091/api/content?module_type=calendar_event&view=calendar'

# Create an all-day event
curl -X POST -b "lifeos_token=$LIFEOS_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{
    "module_type": "calendar_event",
    "is_public": false,
    "payload": {
      "title": "Field trip",
      "date": "2027-01-14",
      "end_date": "2027-01-15",
      "start": null,
      "end": null,
      "location": "Botanical Garden",
      "notes": "Bring notebook"
    }
  }' \
  'http://localhost:3091/api/content'

# Fetch compact widget summary for a specific timezone
curl -b "lifeos_token=$LIFEOS_TOKEN" \
  'http://localhost:3091/api/widgets/summary?module_type=calendar_event&zone=Pacific/Auckland'
```

## CLI Support

Calendar is exposed in [`src/lib/cli/catalog.ts`](../../lib/cli/catalog.ts) as the `calendar` resource (`contentType: "calendar_event"`) with `available` CRUD actions (`list`, `get`, `create`, `update`, `delete`):

```sh
lifeos list calendar --format json
lifeos describe calendar create
```
