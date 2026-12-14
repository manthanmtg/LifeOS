# Binge

Track movies, series, documentaries, and anime in one place.

The **Binge** module logs what is queued, active, completed, or dropped. It supports ratings, notes, platform metadata, poster URLs, rewatch counters, and season/episode progress for series-style titles, with responsive layouts and 44px+ touch targets tuned for mobile, iPad, and desktop.

Admin data is loaded from `/api/content?module_type=binge_item`, and widget data is loaded from `/api/widgets/summary?module_type=binge_item`.

## Using the library

- Use **Add title** to save a movie, series, documentary or anime. Open **Title details** for the year, genres, platform, poster URL and recommender. **Rating & notes** includes a score from 1 to 10 and rewatch tracking.
- Configure a TMDB v3 key under **Binge settings** to enable **Find on TMDB** in the editor. Selecting a result fills the title, type, year and poster, and adds a description if the notes are empty.
- Press `/` to search titles, genres, platforms and recommenders. Combine watch status with type, genre, platform, release year and minimum rating in **Filters**. Remove individual filters or reset the search and filters together.
- Choose a poster grid or compact list. The browser remembers this choice and the sort order (recently added, highest rated, title or release year).
- Select a title to see details, update its status or adjust episodes. Browser history tracks status and open titles through `status` and `id`. Use the title’s actions menu for quick updates, editing or deletion.
- **Continue Watching** appears in the unfiltered, recently added grid for active titles. Use **+1 Ep** for series and anime or **Done** for movies and documentaries.
- **Insights** shows library counts, completion rate, average rating, monthly additions and a breakdown by type. Choose a type to filter the library.

## Local components

| File                              | Responsibility                                                                |
| --------------------------------- | ----------------------------------------------------------------------------- |
| `AdminView.tsx`                   | Library data, preferences, navigation, mutations and overlay state.           |
| `Widget.tsx`                      | Dashboard tile backed by the widget summary.                                  |
| `components/BingeMetrics.tsx`     | Library insights and interactive type breakdown.                              |
| `components/BingeSpotlight.tsx`   | Continue Watching shortcuts.                                                  |
| `components/BingeFilters.tsx`     | Search, status tabs or selector, sort, view switcher and filters.             |
| `components/BingeCard.tsx`        | Poster grid tiles, list rows and title actions.                               |
| `components/BingeSheet.tsx`       | Shared responsive sheets and drawers with dialog focus handling.              |
| `components/BingeDetailModal.tsx` | Metadata, notes, status and episode controls.                                 |
| `components/BingeForm.tsx`        | Create and edit form, TMDB lookup and poster preview.                         |
| `components/PosterArt.tsx`        | Posters with a monogram fallback.                                             |
| `components/helpers.ts`           | Stats, date formatting, sorting, genres, active watches and poster monograms. |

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
