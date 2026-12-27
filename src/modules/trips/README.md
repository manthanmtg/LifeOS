# Trips

Trips is a private, admin-only module for planning daily itineraries, tracking bookings, managing packing lists, monitoring travel costs, and recording travel history. It uses the `trip` discriminator in the shared `content` collection under registry slug `trips` (`adminOnly: true`, `defaultPublic: false`, icon `Plane`). There is no public view. See [info.md](info.md) for the in-app user guide.

## Data schema

[`TripSchema`](model.ts) is a strict Zod object registered as `trip` in [`SchemaRegistry`](../../lib/schemas.ts).

| Field         | Type / Constraints                                                                                    |
| ------------- | ----------------------------------------------------------------------------------------------------- |
| `title`       | Required trimmed string, 1–120 characters                                                             |
| `destination` | Required trimmed string, 1–120 characters                                                             |
| `cover`       | Built-in preset (`alpine`, `coast`, `tokyo`, `peak`, `desert`, `forest`) or valid cover URL (≤ 8,192) |
| `start`       | Required ISO calendar date (`YYYY-MM-DD`)                                                             |
| `end`         | Required ISO calendar date (`YYYY-MM-DD`); must be on or after `start`                                |
| `companions`  | Trimmed string, max 300 characters                                                                    |
| `notes`       | Trimmed string, max 8,000 characters                                                                  |
| `budget`      | Non-negative number, max `999999999`, multiple of `0.01`                                              |
| `currency`    | Three-letter uppercase ISO currency code (`/^[A-Z]{3}$/`)                                             |
| `entries`     | Array of up to 1,000 discriminated entries (`id` must be unique UUID across the trip)                 |

### Entry variants (`kind`)

| `kind`     | Extra fields & constraints                                                                                                                                                                                                                       |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Activity` | `date`, `time` (`""` or `HH:mm`), `place` (≤ 200), `notes` (≤ 2,000), `cost` (≥ 0)                                                                                                                                                               |
| `Booking`  | Same scheduled fields plus `category` (`Flight`, `Stay`, `Train`, `Bus`, `Car`, `Tour`, `Other`), `status` (`Confirmed`, `Pending`, `Cancelled`), `reference` (≤ 100), `link` (`""` or `http(s)` URL ≤ 2,000), `end` (`""` or ISO date ≥ `date`) |
| `Expense`  | `date`, `cost` (> 0, multiple of `0.01`), `category` (`Food`, `Transport`, `Shopping`, `Tickets`, `Other`)                                                                                                                                       |
| `Item`     | `category` (`Essentials`, `Clothing`, `Toiletries`, `Electronics`, `Health`, `Gear`, `Other`), `packed` (boolean), `quantity` (integer `1`–`999`)                                                                                                |

### Cross-field validation

`TripSchema.superRefine()` enforces:

- `end` must be on or after `start`.
- Entry `id` values must be unique within a trip.
- Every dated entry (`Activity`, `Booking`, `Expense`) must have `date` within `[start, end]`, and any `Booking.end` must be within `[date, end]`.

## Module files

| File                               | Role                                                                                                                               |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| [`AdminView.tsx`](AdminView.tsx)   | Fetches trips, manages `?trip=<id>` deep-linking, dialog editor state, optimistic checklist saves, and versioned API calls         |
| [`Library.tsx`](Library.tsx)       | Library view with hero card, template starters, phase filters (`All trips`, `Upcoming`, `In progress`, `History`), and search      |
| [`Planner.tsx`](Planner.tsx)       | Single-trip view with `Itinerary`, `Bookings`, `Packing`, `Budget`, and `Notes` sections plus Google Maps links and offline export |
| [`Editor.tsx`](Editor.tsx)         | Modal forms for trips, entries, notes, and delete confirmation, including `CoverPicker` with loading skeleton and validation       |
| [`model.ts`](model.ts)             | `TripSchema`, types, `covers`, `groups`, `bookingTypes`, `expenseTypes`, `templates`, `essentialItems`, date/phase/stats helpers   |
| [`cover-image.ts`](cover-image.ts) | `MAX_COVER_URL_LENGTH` (`8192`) and `coverImageUrl()` validator/normalizer shared across schema, editor, and renderer              |
| [`offline.ts`](offline.ts)         | `itineraryText()` and `downloadItinerary()` for plain-text offline export (`itinerary-<start>.txt`)                                |
| [`ui.tsx`](ui.tsx)                 | Shared `Action`, `IconButton`, `Cover`, `Meter`, `Hint`, and styling tokens (`panel`, `input`)                                     |
| [`Widget.tsx`](Widget.tsx)         | Bento Grid summary tile showing current/upcoming trip count and next trip title/date range                                         |
| [`info.md`](info.md)               | In-app user guide served via `/api/module-info/trips`                                                                              |

Built-in cover images live in [`public/trips/`](../../../public/trips/credits.md) (`alpine.webp`, `coast.webp`, `tokyo.webp`, `peak.webp`, `desert.webp`, `forest.webp`).

## Key features

- **Starter templates**: Three templates (`Beach escape`, `City break`, `Mountain trek`) populate spaced activities, seven `essentialItems`, and template-specific gear.
- **Library filtering & search**: Filters by trip phase (`Upcoming`, `In progress`, `History`) and performs trimmed case-insensitive search across `title`, `destination`, `companions`, `start`, and `end`. Whitespace-only queries are treated as empty.
- **Cover image handling**: `coverImageUrl()` accepts direct `http://` or `https://` URLs up to 8,192 characters without whitespace, backslashes, or embedded credentials. Unsplash photo pages (`unsplash.com/photos/...`) are rewritten to `/download?w=1600`, while `/s/` search pages are rejected. Remote images render unoptimized with `referrerPolicy="no-referrer"` and fall back to the `alpine` preset on error.
- **Budget rollup**: `stats()` totals all non-zero `cost` values across activities, expenses, and non-cancelled bookings using integer cents arithmetic. `money()` formats amounts via `Intl.NumberFormat("en-IN")`.
- **Optimistic packing updates**: Toggling packing items directly in `Planner` updates state immediately and rolls back if the `PUT` request fails.
- **Offline itinerary export**: `itineraryText()` outputs local-time activities, non-cancelled bookings (with status, reference, link, place, and entry notes), and packing checkboxes while omitting `Expense` entries, cancelled bookings, and trip-level `notes`.

## Privacy, API & concurrency contract

```mermaid
flowchart LR
  UI["Trips AdminView / CLI"] --> Content["/api/content (trip)"]
  Widget["Trips Widget"] --> Summary["/api/widgets/summary?module_type=trip"]
  Content --> DB["content: trip"]
  Summary --> DB
```

- **Always private**: Unauthenticated `GET` requests to [`/api/content?module_type=trip`](../../app/api/content/route.ts) or [`/api/content/[id]`](../../app/api/content/[id]/route.ts) return `401`. `trip` records are excluded from public collection queries. `POST` and `PUT` reject `is_public: true` with `400`, and `PUT` forces `is_public: false`.
- **Optimistic concurrency**: `GET`, `POST`, and `PUT` return a `version` token. `PUT` and `DELETE` require a matching `If-Match: <version>` header (`409` on mismatch). `PATCH /api/content/[id]` returns `405` (`Use a versioned PUT to update trips.`).
- **Widget summary**: [`Widget.tsx`](Widget.tsx) calls `GET /api/widgets/summary?module_type=trip` via `fetchWidgetSummary`. The [summary route](../../app/api/widgets/summary/route.ts) filters to trips with `payload.end >= localDay()`, sorts by `payload.start`, and projects only `title`, `start`, and `end` (no bookings, notes, or costs).
- **CLI access**: Registered as the `trips` resource in [`src/lib/cli/catalog.ts`](../../lib/cli/catalog.ts) backed by the generic content adapter (`list`, `get`, `create`, `update`, `delete`). `list` displays `id`, `payload.title`, `payload.destination`, `payload.start`, and `payload.end` with no extra filters.

## Examples

Create a trip (admin session required):

```sh
curl -X POST http://localhost:3091/api/content \
  -b "lifeos_token=$LIFEOS_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{
    "module_type": "trip",
    "is_public": false,
    "payload": {
      "title": "Kyoto autumn",
      "destination": "Kyoto, Japan",
      "cover": "tokyo",
      "start": "2026-11-10",
      "end": "2026-11-14",
      "companions": "Maya",
      "notes": "",
      "budget": 150000,
      "currency": "INR",
      "entries": []
    }
  }'
```

Update a trip with its current `version`:

```sh
curl -X PUT "http://localhost:3091/api/content/$TRIP_ID" \
  -b "lifeos_token=$LIFEOS_TOKEN" \
  -H 'Content-Type: application/json' \
  -H "If-Match: $TRIP_VERSION" \
  -d '{
    "module_type": "trip",
    "is_public": false,
    "payload": {
      "title": "Kyoto autumn",
      "destination": "Kyoto, Japan",
      "cover": "forest",
      "start": "2026-11-10",
      "end": "2026-11-14",
      "companions": "Maya",
      "notes": "Book rail pass before departure.",
      "budget": 150000,
      "currency": "INR",
      "entries": []
    }
  }'
```

Manage trips via the `lifeos` CLI:

```sh
lifeos list trips --format json
lifeos get trips "$TRIP_ID" --format json
```
