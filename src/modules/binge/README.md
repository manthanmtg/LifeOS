# Binge

Track movies, series, documentaries, and anime in one place.

The **Binge** module uses the LifeOS discriminator pattern (`module_type: "binge_item"`) to log what is queued, active, completed, or dropped. It supports ratings, notes, platform metadata, poster URLs, rewatch counters, and season/episode progress for series-style titles, with responsive layouts and 44px+ touch targets tuned for mobile, iPad, and desktop.

Admin data is loaded from `/api/content?module_type=binge_item`, dashboard Bento Grid tile data is loaded from `/api/widgets/summary?module_type=binge_item`, and optional TMDB metadata lookups run through `/api/binge/search?q=<query>`.

## Using the library

- Use **Add title** to save a movie, series, documentary or anime. Open **Title details** for the year, genres, platform, poster URL and recommender. **Rating & notes** includes a score from 1 to 10 and rewatch tracking.
- Configure a TMDB v3 key under **Binge settings** (`system.bingeSettings.tmdb_api_key`) to enable **Find on TMDB** in the editor. Selecting a result fills the title, type, year and poster, and adds a description if the notes are empty.
- Press `/` to search titles, genres, platforms and recommenders. Combine watch status with type, genre, platform, release year and minimum rating in **Filters**. Remove individual filters or reset the search and filters together. The sticky toolbar accounts for mobile safe-area insets and becomes static on short viewports (`max-height: 500px`).
- Choose a poster grid or compact list. The browser remembers this choice and the sort order (recently added, highest rated, title or release year).
- Select a title to see details, update its status or adjust episodes. Browser history tracks status and open titles through `status` and `id`. Use the title’s actions menu for quick updates, editing or deletion.
- **Continue Watching** appears in the unfiltered, recently added grid for active titles. Use **+1 Ep** for series and anime or **Done** for movies and documentaries.
- **Insights** shows library counts, completion rate, average rating, monthly additions and a breakdown by type. Choose a type to filter the library.
- Inline error alerts wrap long messages safely (`min-w-0 break-words`) so feedback remains readable on narrow mobile screens.

## Local components

| File                              | Responsibility                                                                                                        |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `AdminView.tsx`                   | Library data, preferences, history navigation, TMDB settings, mutations (with stabilized `openDetail`), and overlays. |
| `Widget.tsx`                      | Memoized Bento Grid tile backed by `/api/widgets/summary`, including an unavailable fallback state on fetch errors.   |
| `types.ts`                        | `BingeItemPayload`, `BingeItem`, sort/view types, status/type label and semantic style maps, and `EMPTY_FILTERS`.     |
| `info.md`                         | In-app module help text served via `/api/module-info/binge`.                                                          |
| `components/BingeMetrics.tsx`     | Library insights and interactive type breakdown.                                                                      |
| `components/BingeSpotlight.tsx`   | Continue Watching shortcuts.                                                                                          |
| `components/BingeFilters.tsx`     | Sticky search, status tabs or selector, sort, view switcher, and collapsible filters.                                 |
| `components/BingeCard.tsx`        | Memoized poster grid tiles, list rows, and title actions.                                                             |
| `components/BingeSheet.tsx`       | Shared responsive sheets and drawers with dialog focus handling.                                                      |
| `components/BingeDetailModal.tsx` | Metadata, notes, status, and episode controls.                                                                        |
| `components/BingeForm.tsx`        | Create and edit form, TMDB lookup (`/api/binge/search`), and live poster preview.                                     |
| `components/PosterArt.tsx`        | Posters with a title placeholder behind loading images and a monogram fallback when missing or failed.                |
| `components/helpers.ts`           | Stats, relative date formatting, sorting, genre parsing, active watches, rating descriptors, and poster monograms.    |

Unit and component tests live in `__tests__/` (`AdminView.test.tsx`, `BingeComponents.test.tsx`, `BingeForm.test.tsx`, `Widget.test.tsx`, `helpers.test.ts`) and `components/helpers.test.ts`.

## Data Schema

The `payload` shape is typed by `BingeItemPayload` (wrapped in `BingeItem` with `_id` and `created_at`) in `src/modules/binge/types.ts` and validated server-side by `BingeItemSchema` in `src/lib/schemas.ts` (registered under `SchemaRegistry.binge_item`).

| Field             | Type                                                   | Constraints / Default                               | Description                                  |
| ----------------- | ------------------------------------------------------ | --------------------------------------------------- | -------------------------------------------- |
| `title`           | `string`                                               | Required, trimmed, 1–200 chars                      | The title of the movie or show.              |
| `type`            | `"movie" \| "series" \| "documentary" \| "anime"`      | Default: `"movie"`                                  | The type of content.                         |
| `status`          | `"to_watch" \| "watching" \| "completed" \| "dropped"` | Default: `"to_watch"`                               | The current watch status.                    |
| `rating`          | `number` (optional)                                    | Integer, 1–10                                       | Personal rating from 1 to 10.                |
| `notes`           | `string` (optional)                                    | Trimmed, max 5000 chars                             | Personal thoughts, review, or context.       |
| `genre`           | `string` (optional)                                    | Trimmed, max 100 chars                              | Content genre (supports comma-separated).    |
| `platform`        | `string` (optional)                                    | Trimmed, max 100 chars                              | Where the title is available.                |
| `year`            | `number` (optional)                                    | Integer, 1900–2100                                  | Release year.                                |
| `poster_url`      | `string` (optional)                                    | Trimmed URL, max 500 chars, `http://` or `https://` | URL to the movie/show poster.                |
| `recommended_by`  | `string` (optional)                                    | Trimmed, max 100 chars                              | Who recommended the title.                   |
| `rewatched`       | `boolean`                                              | Default: `false`                                    | Whether the title has been rewatched.        |
| `rewatch_count`   | `number`                                               | Integer, 0–999, default: `0`                        | Total number of rewatches.                   |
| `current_season`  | `number` (optional)                                    | Integer, 1–999                                      | (Series only) Current season being watched.  |
| `current_episode` | `number` (optional)                                    | Integer, 1–10000                                    | (Series only) Current episode being watched. |
| `total_seasons`   | `number` (optional)                                    | Integer, 1–999                                      | (Series only) Total seasons available.       |

## API & Widget Summary

### TMDB metadata lookup

`GET /api/binge/search?q=<query>` (admin-protected by `src/proxy.ts`):

- Validates `q` as a trimmed string between 1 and 200 characters.
- Reads `system.bingeSettings.tmdb_api_key` from MongoDB (never logged or echoed); returns `400` with a setup hint if unconfigured.
- Queries TMDB `/3/search/multi` (with a 10s timeout and `include_adult=false`) and returns up to 8 `movie`/`tv` results as `{ matches }`, each containing `tmdb_id`, `type` (`"movie" | "series"`), `title`, `year`, `poster_url`, and `overview`.

### Widget summary

The dashboard widget fetches `/api/widgets/summary?module_type=binge_item` instead of the full collection. The route projects only `title`, `status`, `rating`, `current_season`, and `current_episode` across `binge_item` documents sorted by `created_at` descending (without filtering on `is_public`), and returns:

| Field           | Description                                                                        |
| --------------- | ---------------------------------------------------------------------------------- |
| `total`         | Count of Binge titles.                                                             |
| `watchingCount` | Count of titles with `status: "watching"`.                                         |
| `avgRating`     | Average of numeric ratings, or `0` when nothing is rated (not shown in widget UI). |
| `latest`        | The newest active watch, including title and optional season/episode progress.     |

`Widget.tsx` renders `watchingCount` (`"currently watching"`) and highlights `latest` (with `S{season} · E{episode}` when present), or an empty-state prompt based on `total`. If the summary request fails, it renders `—` (`"summary unavailable"`) with a `danger` highlight directing the user to open Binge and retry.

## CLI Integration

Binge is exposed as an `available` resource in the `lifeos` CLI (`src/lib/cli/catalog.ts`, `src/lib/cli/adapters/binge.ts`):

- **Actions**: `list`, `get`, `create`, `update`, `delete`, and `run binge summary`.
- **List filters**: `status`, `type`, `platform` (case-insensitive), `rewatched` (`true` / `false`), and `search` (case-insensitive across `title`, `genre`, `platform`, `recommended_by`, and `notes`).

```bash
# List titles currently being watched
lifeos list binge --filter status watching --format json

# Add a series to the watchlist
lifeos create binge --title "Andor" --type series --status watching --platform "Disney+"

# Update status and rating (requires current --version)
lifeos update binge "$binge_id" --version "$version" --status completed --rating 9

# Summarize status counts, ratings, and next up
lifeos run binge summary --format json
```

## Registration

- **Slug**: `binge`
- **Admin route**: `/admin/binge`
- **Content type**: `binge_item`
- **Icon**: `Tv`
- **Default visibility**: private (`defaultPublic: false`)
- **Dashboard widget**: dynamically imported in `src/app/admin/page.tsx`
- **Tags**: `tv`, `movies`, `watchlist`, `entertainment`

## Example Usage

Creating a new Binge item through `/api/content`:

```typescript
const newItem = {
  module_type: "binge_item",
  is_public: false,
  payload: {
    title: "Breaking Bad",
    type: "series",
    status: "watching",
    rating: 9,
    genre: "Crime, Drama",
    platform: "Netflix",
    year: 2008,
    rewatched: false,
    rewatch_count: 0,
    current_season: 2,
    current_episode: 4,
  },
};
```
