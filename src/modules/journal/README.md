# Journal

Journal is a private, admin-only module for daily entries, memories, reflections, gratitude notes, wins, and dreams. It uses the `journal_entry` discriminator in the shared `content` collection under registry slug `journal` (`adminOnly: true`, `defaultPublic: false`, icon `BookHeart`, grouped under Wellness in the sidebar). There is no public view. See [info.md](info.md) for the in-app user guide.

## Data schema

[`JournalSchema`](model.ts) is a strict Zod object registered as `journal_entry` in [`SchemaRegistry`](../../lib/schemas.ts). Unknown keys are rejected.

| Field     | Type / Constraints                                                                                       | Default   |
| --------- | -------------------------------------------------------------------------------------------------------- | --------- |
| `date`    | Required ISO calendar date (`z.iso.date()`, e.g. `2026-03-01`)                                           | —         |
| `title`   | Trimmed string, max 160 characters                                                                       | `""`      |
| `body`    | Required trimmed string, 1–50,000 characters                                                             | —         |
| `kind`    | Enum: `Daily`, `Memory`, `Reflection`, `Gratitude`, `Win`, `Dream`                                       | `"Daily"` |
| `mood`    | Nullable enum: `Great`, `Good`, `Okay`, `Low`, `Rough`                                                   | `null`    |
| `place`   | Trimmed string, max 120 characters                                                                       | `""`      |
| `tags`    | Array of up to 12 non-empty trimmed strings (1–40 chars each); `parseTags()` lowercases and deduplicates | `[]`      |
| `starred` | Boolean                                                                                                  | `false`   |
| `photo`   | Nullable JPEG data URL (`^data:image\/jpeg;base64,\/9j\/...`), max 1,500,000 characters                  | `null`    |

Exported types in [`model.ts`](model.ts): `Entry`, `JournalRecord` (includes `_id`, `created_at`, `payload`, `version`), and `Preview` (omits `payload.photo` and adds `hasPhoto: boolean`).

## Module files

| File                                                     | Role                                                                                            |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| [`AdminView.tsx`](AdminView.tsx)                         | Timeline view, themed lakeshore header, starter/daily prompts, search, filters, paging          |
| [`AdminView.test.tsx`](AdminView.test.tsx)               | Vitest/RTL tests for panel associations, active filter counts, and result count announcements   |
| [`Calendar.tsx`](Calendar.tsx)                           | Monthly calendar with `<abbr>` weekday labels, entry dots, month selector, prev/next, and Today |
| [`EntryDialog.tsx`](EntryDialog.tsx)                     | Native `<dialog>` reader/editor with client-side photo resizing, star toggle, confirm           |
| [`Landscape.tsx`](Landscape.tsx)                         | Theme-aware inline SVG lakeshore banner (adapts to light and dark themes)                       |
| [`Widget.tsx`](Widget.tsx)                               | Bento Grid widget displaying total entries and today's count with error-state fallback          |
| [`__tests__/Widget.test.tsx`](__tests__/Widget.test.tsx) | Vitest/RTL tests for summary failure, empty, prompt, and logged-today widget states             |
| [`library.ts`](library.ts)                               | 12 built-in prompts, local date helpers, `parseTags`, `filterEntries`, API `request()`          |
| [`model.ts`](model.ts)                                   | `kinds`, `moods`, `JournalSchema`, and TypeScript record/preview types                          |
| [`presentation.ts`](presentation.ts)                     | Shared button/field class tokens and Lucide `moodIcons` map                                     |
| [`library.test.ts`](library.test.ts)                     | Focused Vitest unit tests for date/schema validation, tag parsing, and filtering                |
| [`info.md`](info.md)                                     | In-app user guidance served via `/api/module-info/journal`                                      |

## Key features

- **Timeline & paging**: Loads lightweight previews sorted by `payload.date` and `created_at` descending, grouped by month, revealing 25 entries at a time.
- **Prompts & rediscovery**: Offers 12 rotating prompts (3 at a time in the empty state, plus a daily prompt card). When multiple entries exist without active filters, shows either **On this day in years past** (matching month/day from earlier dates) or **Revisit a random entry**.
- **Search & filters**: Combines multi-word search (across title, body, place, kind, mood, date, and `#tag`) with day selection, starred toggle, kind, mood, tag, and photo-only filters.
- **Client-side photo handling**: Accepts JPEG, PNG, or WebP files up to 20 MB, resizes to fit within 1440 px via `<canvas>`, and encodes as JPEG (quality `0.82`, falling back to `0.58` if over 1,500,000 chars).
- **Safe editing**: Supports `Cmd/Ctrl + Enter` to save, `beforeunload` warnings for unsaved edits, and inline confirmation banners before discarding drafts or permanently deleting entries.
- **Accessibility**: Groups view toggles under `role="group"` (`Entry view`), wires Calendar and Filters toggles to `#journal-calendar-panel` and `#journal-filters-panel` via `aria-controls`/`aria-expanded`, labels active filter counts (`Filters (N active)`), announces filtered totals with `role="status"`, and renders calendar weekday headers as `<abbr>` elements (`Monday`–`Sunday`) alongside `aria-current="date"` and `aria-pressed` day buttons.

## Privacy, API & concurrency contract

- **Always private**: Unauthenticated `GET` requests to `/api/content?module_type=journal_entry` or `/api/content/[id]` return `401` (even if a stored document had `is_public: true`), and journal records are excluded from unfiltered public queries. `POST` and `PUT` reject `is_public: true` with `400`, and `PUT` forces `is_public: false`.
- **Timeline projection**: `GET /api/content?module_type=journal_entry&view=timeline` omits `payload.photo` and returns `hasPhoto` so photo bytes are only fetched when opening an entry.
- **Optimistic concurrency**: `GET /api/content/[id]` returns `{ ...record, version }`. Both `PUT` and `DELETE` require `If-Match: <version>` (returning `409` on mismatch or missing header), and `PUT` responds with the new `version`.
- **PATCH disabled**: `PATCH /api/content/[id]` returns `400` (`Use a versioned PUT to update Journal entries.`).
- **Widget summary**: [`Widget.tsx`](Widget.tsx) fetches `GET /api/widgets/summary?module_type=journal_entry`, which returns `{ total, today }` computed with `localDay()` in [`summary/route.ts`](../../app/api/widgets/summary/route.ts), and renders `WidgetStat` + `WidgetHighlight` inside `WidgetCard` linking to `/admin/journal`. It distinguishes a failed fetch (`warning` highlight with `Unable to load journal summary`) from an empty journal (`No entries yet`), a day without entries (`Write about today`), and entries logged today (`success` highlight).
- **CLI access**: Registered as the `journal` resource in [`src/lib/cli/catalog.ts`](../../lib/cli/catalog.ts) and wired to the generic content adapter in [`src/lib/cli/dispatch.ts`](../../lib/cli/dispatch.ts), exposing `list`, `get`, `create`, `update`, and `delete` with `JournalSchema` / `JournalSchema.partial()`.

## Examples

Fetch timeline previews (photo bytes omitted):

```sh
curl -b "lifeos_token=$LIFEOS_TOKEN" \
  'http://localhost:3091/api/content?module_type=journal_entry&view=timeline'
```

Create a private journal entry:

```sh
curl -X POST http://localhost:3091/api/content \
  -b "lifeos_token=$LIFEOS_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{
    "module_type": "journal_entry",
    "is_public": false,
    "payload": {
      "date": "2026-03-01",
      "kind": "Memory",
      "title": "Morning walk",
      "body": "Quiet air and coffee by the lake.",
      "mood": "Good",
      "place": "Pune",
      "tags": ["morning", "walk"]
    }
  }'
```

Update an entry using the `version` returned by `GET /api/content/[id]`:

```sh
curl -X PUT "http://localhost:3091/api/content/$ENTRY_ID" \
  -b "lifeos_token=$LIFEOS_TOKEN" \
  -H 'Content-Type: application/json' \
  -H "If-Match: $ENTRY_VERSION" \
  -d '{
    "is_public": false,
    "payload": {
      "date": "2026-03-01",
      "kind": "Memory",
      "title": "Morning walk",
      "body": "Quiet air and coffee by the lake.",
      "mood": "Great",
      "starred": true,
      "tags": ["morning", "walk"]
    }
  }'
```
