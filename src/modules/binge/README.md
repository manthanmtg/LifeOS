# Binge

Track movies, series, documentaries, and anime in one place.

The **Binge** module logs what is queued, active, completed, or dropped. It supports ratings, notes, platform metadata, poster URLs, rewatch counters, and season/episode progress for series-style titles, with responsive layouts and 44px+ touch targets tuned for mobile, iPad, and desktop.

Admin data is loaded from `/api/content?module_type=binge_item`, and widget data is loaded from `/api/widgets/summary?module_type=binge_item`.

## Features

- **Content Types**: Track `movie`, `series`, `documentary`, and `anime`.
- **Status Management**: Manage titles across `to_watch`, `watching`, `completed`, and `dropped`, including one-tap status changes from the spotlight rail and detail modal.
- **Continue Watching & Next Up Spotlight**: Horizontal snap-scrolling rails surface currently active watches (with one-tap `+1 Ep` or `Done` quick actions) and the newest `to_watch` picks (with one-tap `Start`).
- **Search, Sort, View Modes & Filters**: Search by title, genre, platform, or recommender; sort by recently added, highest rated, title, or release year; switch between poster-first grid and compact list views; and filter by status (with live counts) and content type.
- **Series Tracking**: Record current season, current episode, and total seasons for `series` and `anime`, with inline `+1 Ep` buttons on cards/spotlight and `+` / `-` steppers in the detail modal and form.
- **Rich Metadata & Detail Modal**: Store ratings from 1 to 10, notes, genre, platform, release year, poster URL (with automatic monogram fallback when missing or unreachable), and recommender. Clicking any title opens a full detail sheet/modal.
- **Rewatch Tracking**: Mark rewatched titles and keep a rewatch count.
- **Bento Metrics & Format Distribution**: Shows Library, Watching, Completed (with completion rate), and Avg Score KPIs with 6-month sparklines plus an interactive type distribution bar.
- **TMDB Metadata Lookup (optional)**: Store a TMDB v3 API key under Binge → TMDB Key (saved in `system.bingeSettings.tmdb_api_key`, never displayed or logged). Once configured, the add-item modal offers a "Find on TMDB" search that fills title, type, year, and poster URL with a live poster preview.
- **Dashboard Widget**: Uses the constrained widget contract: one hero metric for currently watching, one latest active-title highlight, and footer stats for total titles and average rating.

## Local Components

| File                              | Responsibility                                                                                                                                                                   |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AdminView.tsx`                   | Fetches `binge_item` documents, owns filtering/sorting/view state, handles quick status and episode mutations, and coordinates modals.                                           |
| `Widget.tsx`                      | Fetches `/api/widgets/summary?module_type=binge_item` and renders the constrained dashboard tile.                                                                                |
| `components/BingeMetrics.tsx`     | Renders the 4-card Bento KPI strip, 6-month sparklines, and interactive format distribution bar.                                                                                 |
| `components/BingeSpotlight.tsx`   | Renders horizontal snap-scroll rails for Continue Watching (`+1 Ep` / `Done`) and Next Up (`Start`).                                                                             |
| `components/BingeFilters.tsx`     | Renders the search bar, sort selector, grid/list view toggle, and scrollable status/type filter chips.                                                                           |
| `components/BingeCard.tsx`        | Displays 2:3 poster art, status hairline, badges, rating pill, optional series progress + quick `+1 Ep`, notes, and touch-friendly edit/delete actions in grid and list modes.   |
| `components/BingeDetailModal.tsx` | Responsive bottom-sheet/modal showing full poster, complete notes, one-tap status switcher, live episode stepper, and edit/delete actions.                                       |
| `components/BingeForm.tsx`        | Responsive sheet/modal for creating and editing `binge_item` payloads through `/api/content`, with live poster preview, episode steppers, rating grid, and optional TMDB lookup. |
| `components/PosterArt.tsx`        | Renders poster artwork with graceful error fallback to a stylized type-aware monogram cover.                                                                                     |
| `components/helpers.ts`           | Pure helpers: `buildBingeStats`, `formatRelativeDate`, `pickNextUp`, `pickCurrentlyWatching`, `sortBingeItems`, `getRatingDescriptor`, and `getTitleMonogram`.                   |

## Data Schema

The `payload` shape is represented by `BingeItem` in `src/modules/binge/types.ts` and by the Zod `BingeItemSchema` registered in `SchemaRegistry` (`src/lib/schemas.ts`) — all writes through `/api/content` are validated server-side.

| Field             | Type                                                   | Description                                  |
| ----------------- | ------------------------------------------------------ | -------------------------------------------- |
| `title`           | `string`                                               | The title of the movie or show.              |
| `type`            | `"movie" \| "series" \| "documentary" \| "anime"`      | The type of content.                         |
| `status`          | `"to_watch" \| "watching" \| "completed" \| "dropped"` | The current watch status.                    |
| `rating`          | `number` (optional)                                    | Rating from 1 to 10.                         |
| `notes`           | `string` (optional)                                    | Personal thoughts, review, or context.       |
| `genre`           | `string` (optional)                                    | Content genre.                               |
| `platform`        | `string` (optional)                                    | Where the title is available.                |
| `year`            | `number` (optional)                                    | Release year.                                |
| `poster_url`      | `string` (optional)                                    | URL to the movie/show poster.                |
| `recommended_by`  | `string` (optional)                                    | Who recommended the title.                   |
| `rewatched`       | `boolean`                                              | Whether the title has been rewatched.        |
| `rewatch_count`   | `number`                                               | Total number of rewatches.                   |
| `current_season`  | `number` (optional)                                    | (Series only) Current season being watched.  |
| `current_episode` | `number` (optional)                                    | (Series only) Current episode being watched. |
| `total_seasons`   | `number` (optional)                                    | (Series only) Total seasons available.       |

## Widget Summary

The widget does not fetch the full admin collection. The `/api/widgets/summary` route projects only `title`, `status`, `rating`, `current_season`, and `current_episode` for private `binge_item` documents, then returns:

| Field           | Description                                                                    |
| --------------- | ------------------------------------------------------------------------------ |
| `total`         | Count of private Binge titles.                                                 |
| `watchingCount` | Count of titles with `status: "watching"`.                                     |
| `avgRating`     | Average of numeric ratings, or `0` when nothing is rated.                      |
| `latest`        | The newest active watch, including title and optional season/episode progress. |

## Registration

- **Admin route**: `/admin/binge`
- **Content type**: `binge_item`
- **Icon**: `Tv`
- **Default visibility**: private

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
