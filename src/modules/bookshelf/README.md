# Bookshelf Module

The Bookshelf module tracks your book collection, reading progress, ratings, and personal notes. It provides a visual library for active, completed, abandoned, and to-read books.

## Overview

| Property           | Value                                               |
| ------------------ | --------------------------------------------------- |
| Registry slug      | `bookshelf`                                         |
| Content type       | `book`                                              |
| Icon               | `Library`                                           |
| Default visibility | Private (`defaultPublic: false`)                    |
| Admin route        | `/admin/bookshelf`                                  |
| Public route       | `/bookshelf`                                        |
| Module settings    | `bookshelfSettings` (`defaultStatus`, `yearlyGoal`) |

## Data Schema

The module payload is validated by `BookSchema` in `src/lib/schemas.ts`.

| Field          | Type       | Rules                                                                                                                      |
| -------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------- |
| `title`        | `string`   | Required, trimmed, 1–300 chars.                                                                                            |
| `author`       | `string`   | Required, trimmed, 1–200 chars.                                                                                            |
| `isbn`         | `string`   | Optional, trimmed, 1–20 chars. Accepted by schema, API, and CLI (no input field in `BookForm`).                            |
| `cover_url`    | `string`   | Optional valid `http://` or `https://` URL, trimmed, max 2048 chars.                                                       |
| `status`       | `enum`     | `want_to_read`, `reading`, `completed`, or `abandoned`. Defaults to `want_to_read`.                                        |
| `total_pages`  | `number`   | Optional positive integer, max `50000`.                                                                                    |
| `current_page` | `number`   | Integer `>= 0`. Defaults to `0`. `BookForm` also prevents `current_page > total_pages`.                                    |
| `rating`       | `number`   | Optional integer from `1` to `5`.                                                                                          |
| `started_at`   | `string`   | Optional ISO datetime string. `BookForm` defaults it to now on create when `status` is `reading` and the input is blank.   |
| `finished_at`  | `string`   | Optional ISO datetime string. `BookForm` defaults it to now on create when `status` is `completed` and the input is blank. |
| `summary`      | `string`   | Optional, trimmed, 1–5000 chars.                                                                                           |
| `notes`        | `string`   | Optional, trimmed, 1–5000 chars.                                                                                           |
| `tags`         | `string[]` | Trimmed strings (1–50 chars each), max 20 items. Defaults to `[]`.                                                         |

## Features

- **Library Management**: Add, edit, and delete books via `/api/content?module_type=book` and `/api/content/[id]`. `BookForm` supports quick-status chips when creating a book, enforces schema-aligned input limits and HTTP/HTTPS cover URL validation, uses accessible close/rating controls, and surfaces errors with `role="alert"`.
- **Progress & Lifecycle Tracking**: Tracks `current_page` against `total_pages` (rendered as a progress bar on non-completed books) and moves entries through `want_to_read`, `reading`, `completed`, and `abandoned`. `AdminView` also integrates `useDashboardItem` to open a book for editing from dashboard deep links.
- **Search, Filtering & Sorting**: `BookshelfFilters` filters by status and case-insensitive search (`title`, `author`, `tags`), and sorts ascending or descending by `created_at`, `title`, `author`, or `rating`.
- **Reading Insights & Settings**: Clicking **Insights** opens a responsive `Dialog` sheet (bottom sheet up to `85dvh` on mobile, centered modal on `md+`) rendering `BookshelfMetrics` with 6-month completion sparklines, average rating, total pages read, yearly goal progress bar, and top-rated books (rating `>= 4`). `BookshelfSettingsPanel` persists `defaultStatus` and `yearlyGoal` under `bookshelfSettings`.
- **Public View**: Read-only library grouped by status (`reading`, `want_to_read`, `completed`, `abandoned`) with aggregate stats, search input, accessible status filter buttons (`aria-pressed`), and `aria-labelledby` status sections.
- **Dashboard Widget**: Fetches `/api/widgets/summary?module_type=book` via `fetchWidgetSummary` (returning `total`, `completedCount`, `avgRating`, `pagesRead`, and `current`). Spotlights the most recently created `reading` book with its completion percentage; when idle, summarizes pages read and average rating (or an onboarding prompt when empty). Renders a warning fallback (`AlertTriangle`) when the summary request fails or returns empty data.
- **Loading & Error States**: `AdminView` shows `AdminModuleSkeleton` during initial load, lazy-loads `BookForm` and `BookshelfSettingsPanel` with `BookshelfPanelSkeleton` fallbacks, and displays a `role="alert"` retry banner on fetch failure. `BookSkeleton` provides an accessible `role="status"` / `aria-busy="true"` card grid built with `SkeletonBlock`.
- **CLI Surface**: Registered in `src/lib/cli/catalog.ts` under resource `bookshelf` with actions `list`, `get`, `create`, `update`, `delete`, `update-progress`, `settings-get`, and `settings-update`. `list` supports `status`, `tag`, `rating`, and `search` (case-insensitive across `title`, `author`, `isbn`, `summary`, `notes`, and `tags`).

## File Map

| File                                     | Responsibility                                                                                                   |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `AdminView.tsx`                          | Admin library with header actions, stats calculation, sorting/filtering, Insights dialog, error retry, and CRUD. |
| `Widget.tsx`                             | Dashboard summary tile displaying library total, active spotlight or idle stats, and summary error state.        |
| `PublicView.tsx`                         | Public read-only gallery grouped by status with summary stats, search, and status filters.                       |
| `components/BookCard.tsx`                | Memoized book card with cover image, status badge, star rating, relative dates, progress bar, summary, and tags. |
| `components/BookForm.tsx`                | Create/edit form with quick-status chips, schema-aligned input constraints, date helpers, and star rating input. |
| `components/BookshelfFilters.tsx`        | Search input, sort field/direction controls, visible count, and status filter chip group.                        |
| `components/BookshelfMetrics.tsx`        | Stats grid with sparklines, yearly goal progress bar, and top-rated books rendered in the Insights dialog.       |
| `components/BookshelfSettings.tsx`       | Admin panel to configure `defaultStatus` and `yearlyGoal`.                                                       |
| `components/BookSkeleton.tsx`            | Accessible (`role="status"`, `aria-busy="true"`) loading skeleton grid using `SkeletonBlock`.                    |
| `components/types.ts`                    | Book status constants, labels/styles, interfaces, defaults, and integer/date parsing helpers.                    |
| `__tests__/AdminView.test.tsx`           | Unit tests for admin view loading, error handling, insights, and CRUD flows.                                     |
| `__tests__/BookshelfComponents.test.tsx` | Unit tests for `BookForm`, `BookCard`, `BookSkeleton`, and supporting bookshelf components.                      |
| `__tests__/types.test.ts`                | Unit tests for numeric and date helper functions in `components/types.ts`.                                       |
| `__tests__/Widget.test.tsx`              | Unit tests for widget active spotlight, idle summary, empty state, and error handling.                           |

## Example Usage

### Creating a New Book (API)

```bash
curl -X POST http://localhost:3091/api/content \
  -H "Content-Type: application/json" \
  -d '{
    "module_type": "book",
    "is_public": false,
    "payload": {
      "title": "The Pragmatic Programmer",
      "author": "David Thomas, Andrew Hunt",
      "status": "reading",
      "current_page": 45,
      "total_pages": 352,
      "started_at": "2026-05-01T10:00:00.000Z",
      "tags": ["software", "career"]
    }
  }'
```

### Widget Summary Payload

`GET /api/widgets/summary?module_type=book` returns:

```json
{
  "data": {
    "total": 12,
    "completedCount": 7,
    "avgRating": 4.4,
    "pagesRead": 2180,
    "current": {
      "title": "The Pragmatic Programmer",
      "author": "David Thomas, Andrew Hunt",
      "progress": 13
    }
  }
}
```

### CLI Examples

```bash
# List books currently being read
lifeos list bookshelf --filter status reading --format json

# Add a book
lifeos create bookshelf --title "Dune" --author "Frank Herbert" --status reading --total-pages 412

# Update page progress and auto-update status
printf '%s' '{"current_page":200}' | lifeos run bookshelf update-progress "$book_id" --version "$version" --input -

# Fetch or update module settings
lifeos run bookshelf settings-get --format json
printf '%s' '{"yearlyGoal":24,"defaultStatus":"reading"}' | lifeos run bookshelf settings-update --version "$version" --input -
```
