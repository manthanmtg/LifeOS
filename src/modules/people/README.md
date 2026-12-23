# People Module

## Overview

The People module acts as a personal CRM within LifeOS. It helps you manage contacts, remember birthdays, log interactions, and stay in touch with your network.

| Property       | Value                                                    |
| :------------- | :------------------------------------------------------- |
| Registry slug  | `people` (`src/registry.ts`)                             |
| Content type   | `person` (`content` collection, discriminator pattern)   |
| Default public | `false` (admin-only; no `PublicView.tsx`)                |
| Icon           | `Users`                                                  |
| Admin route    | `/admin/people` (`src/modules/people/AdminView.tsx`)     |
| Widget         | `src/modules/people/Widget.tsx` → `href="/admin/people"` |
| Tags           | `contacts`, `crm`, `relationships`, `network`            |

## Key Files

| File                                              | Purpose                                                                           |
| :------------------------------------------------ | :-------------------------------------------------------------------------------- |
| `AdminView.tsx`                                   | Directory list/profile view, CRUD via `/api/content`, quick interaction logging.  |
| `Widget.tsx`                                      | Dashboard bento tile fetching `/api/widgets/summary?module_type=person`.          |
| `insights.ts`                                     | Search/filter/sort helpers, `getPeopleSummary`, `getPeopleCounts`, date utils.    |
| `birthday.ts`                                     | Calendar-day difference and leap-year-safe birthday occurrence calculations.      |
| `config.ts`                                       | `PeopleSettings` types and disabled-by-default notification settings.             |
| `types.ts`                                        | `RELATIONSHIPS`, `INTERACTION_TYPES`, `Person`, and `PersonPayload` interfaces.   |
| `components/PeopleFilters.tsx`                    | Directory buckets (`Everyone`, `Inner circle`, `Birthdays`, `Catch up`) & filter. |
| `components/PeopleHeader.tsx`                     | Search bar, reminders settings trigger, and add-contact action.                   |
| `components/PersonCard.tsx`                       | Compact/full contact card for the directory and inner circle strip.               |
| `components/PersonProfile.tsx`                    | Detailed contact view with notes, interactions, documents, and reminder status.   |
| `components/PersonForm.tsx`                       | Create/edit form backed by `PersonSchema`.                                        |
| `components/PersonDocuments.tsx`                  | Base64 attachment upload/download/removal (5 MB per file).                        |
| `components/PeopleNotificationSettingsDialog.tsx` | People-wide and relationship-level reminder configuration dialog.                 |
| `components/interactions.ts`                      | Shared icon and label maps for interaction types.                                 |

## Data Schema

The module uses the `person` content type. The `PersonPayload` interface (`src/modules/people/types.ts`) is validated by `PersonSchema` (`src/lib/schemas.ts`):

| Field            | Type                             | Constraints / Default                                                                              |
| :--------------- | :------------------------------- | :------------------------------------------------------------------------------------------------- |
| `name`           | `string`                         | Required, trimmed, 1–100 chars.                                                                    |
| `relationship`   | `Relationship`                   | `family`, `friend`, `colleague`, `acquaintance`, `mentor`, `client`, `other`. Default `friend`.    |
| `phone`          | `string` (optional)              | Trimmed, 7–50 chars, digits/spaces/parentheses/dots/dashes with optional leading `+`.              |
| `email`          | `string` (optional)              | Valid email (max 320 chars) or `""`.                                                               |
| `company`        | `string` (optional)              | Trimmed, max 100 chars.                                                                            |
| `role`           | `string` (optional)              | Trimmed, max 100 chars.                                                                            |
| `birthday`       | `YYYY-MM-DD` (optional)          | Valid calendar date (`CalendarDateSchema`).                                                        |
| `avatar_url`     | `string` (optional)              | Valid URL (max 2048 chars) or `""`.                                                                |
| `profile_pic`    | `object` (optional)              | `{ data, content_type }` — base64 image (max ~5 MB), `ImageMimeTypeSchema`.                        |
| `interests`      | `string[]`                       | Up to 20 trimmed non-empty strings (max 50 chars each). Default `[]`.                              |
| `tags`           | `string[]`                       | Up to 20 trimmed non-empty strings (max 50 chars each). Default `[]`.                              |
| `notes`          | `string` (optional)              | Trimmed, max 5000 chars.                                                                           |
| `social_links`   | `SocialLink[]`                   | Up to 50 `{ platform, url }` entries (`HttpOrMailtoUrlSchema`). Default `[]`.                      |
| `interactions`   | `Interaction[]`                  | `{ date: YYYY-MM-DD, type, note? }` (`note` max 2000 chars, `type` default `other`). Default `[]`. |
| `last_contacted` | `YYYY-MM-DD` (optional)          | Valid calendar date (`CalendarDateSchema`).                                                        |
| `is_favorite`    | `boolean`                        | Default `false`.                                                                                   |
| `documents`      | `PersonDocument[]`               | `{ id, name, filename, content_type, data, size, added_at }` (max 5 MB each). Default `[]`.        |
| `notifications`  | `NotificationPreferences` (opt.) | Restricted by `PersonNotificationPreferencesSchema` to `birthday` and `contact_reminder` events.   |

_Interaction types: `call`, `meeting`, `in_person`, `message`, `email`, `gift`, and `other`._

## Features

- **Contact Directory & Search:** Filter by bucket (`Everyone`, `Inner circle`, `Birthdays`, `Catch up`) and relationship type, or search across name, company, role, email, phone, notes, interests, and tags.
- **Inner Circle:** Highlights favorite contacts at the top of the directory, with a mobile `Compact` toggle.
- **Interaction Tracking:** Log communications with a calendar date, type, and optional note. `AdminView.tsx` recalculates `last_contacted` from the latest interaction date when updating interactions.
- **Birthday Tracking:** `getBirthdayDetails()` marks birthdays within the next 30 days (`UPCOMING_BIRTHDAY_WINDOW_DAYS = 30`) as upcoming, handles February 29 birthdays on March 1 in non-leap years, and computes age turning.
- **Catch-Up & Network Health (`insights.ts`):**
  - `getDerivedLastContacted()` checks `payload.last_contacted` first, falling back to the latest entry in `payload.interactions`.
  - Unlogged contacts (no derived last contact date) are excluded from `staleCount` and the `Catch up` bucket.
  - Contacts with `daysSince > 90` (`STALE_CONTACT_DAYS = 90`) count as stale; contacts with `daysSince <= 14` (`RECENT_CONTACT_DAYS = 14`) count as recently contacted.
  - `healthScore` is the rounded percentage of all contacts contacted within the last 90 days (`0` when empty).
- **Dashboard Widget Summary (`/api/widgets/summary?module_type=person`):** Uses `loadPeopleSettings()` and `contactDates()` from `src/lib/dashboard/people.ts` on top of `getPeopleSummary()`. It overrides `staleCount` and `stalestPerson` using notification-configured contact reminder due dates (`dates.contact <= today && dates.last`), and only includes `nextBirthday` when a birthday notification rule is active and the next occurrence is within `Math.max(30, ...birthday.offsets_days)` days.
- **People Reminders:** Configure People-wide, relationship-level, and person-level birthday and contact-cadence reminders through the shared notification platform.

## Reminder Precedence

People reminders are opt-in and use the same shared delivery channels as other LifeOS notifications. Birthday reminders use the `birthday` event. Contact-cadence reminders use the `contact_reminder` event with a `cadence_days` value and are based on the more recent of `last_contacted` and the latest logged interaction date. The effective rule for each event is resolved in this order:

1. Person-level `payload.notifications`.
2. Relationship override in `system.peopleSettings.birthdayNotifications.relationships` or `system.peopleSettings.contactNotifications.relationships`.
3. People-wide default in `system.peopleSettings.birthdayNotifications.default` or `system.peopleSettings.contactNotifications.default`.
4. Built-in disabled default.

For a person, omitting an event rule means inherit that event. Event-specific opt-outs use `disabled_events`, for example `{ enabled: true, disabled_events: ["birthday"], rules: [] }`. Legacy `{ enabled: false, rules: [] }` still disables person-level reminders. February 29 birthdays use March 1 in non-leap years. Contact reminders remain due until a notification delivery is created, then the delivery ledger deduplicates further sends until the next contact changes the due date.

## Example Usage

### Logging an interaction via the Content API

`PUT /api/content/[id]` validates the full `payload` against `PersonSchema`, and interaction/contact dates use `YYYY-MM-DD` (`CalendarDateSchema`):

```typescript
import { localDateKey } from "@/modules/people/insights";

const interaction = {
  date: localDateKey(), // e.g. "2026-12-21"
  type: "meeting" as const,
  note: "Discussed Q3 goals over coffee",
};

const interactions = [...existingPerson.payload.interactions, interaction];

await fetch(`/api/content/${existingPerson._id}`, {
  method: "PUT",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    payload: {
      ...existingPerson.payload,
      interactions,
      last_contacted: interaction.date,
    },
  }),
});
```

### CLI Examples

The `people` surface is available through the `lifeos` CLI (`src/lib/cli/catalog.ts`):

```bash
lifeos get people "$person_id"
lifeos update people "$person_id" --version "$version" --last-contacted 2026-12-21
lifeos delete people "$person_id" --version "$version" --yes
```

### Dashboard Widget

`PeopleWidget` (`src/modules/people/Widget.tsx`) follows the LifeOS Widget Contract: it wraps a single `WidgetStat` (`total` contacts) and one `WidgetHighlight` (error state, empty state, due catch-ups, upcoming birthday, or network health score) inside `WidgetCard` with `href="/admin/people"`. It fetches its compact payload from `/api/widgets/summary?module_type=person` via `fetchWidgetSummary()`.
