# Reading Module

The Reading module is a personalized information queue designed to help you manage and track content you want to consume later, such as articles, research papers, videos, and podcasts.

## Overview

In an age of information overload, the Reading module acts as a "buffer" for your intellectual intake. Instead of leaving dozens of tabs open, you can save items to your queue, assign priorities, and categorize them for deep-dive sessions.

## Data Schema

The module uses the `ReadingItemSchema` defined in `src/lib/schemas.ts`:

| Field           | Type       | Description                                                           |
| :-------------- | :--------- | :-------------------------------------------------------------------- |
| `url`           | `string`   | HTTP or HTTPS URL, up to 2048 characters (required).                  |
| `title`         | `string`   | Descriptive title (1-500 chars, Required).                            |
| `source_domain` | `string`   | Automatically extracted domain (Optional).                            |
| `priority`      | `enum`     | `high`, `medium`, `low` (Default: `medium`).                          |
| `type`          | `string`   | Lowercase slug, up to 50 characters (default: `article`).             |
| `is_read`       | `boolean`  | Completion status (Default: `false`).                                 |
| `read_at`       | `datetime` | ISO timestamp of when the item was marked read.                       |
| `notes`         | `string`   | Personal takeaways or summaries (Max 5000 chars).                     |
| `tags`          | `string[]` | Up to 20 nonempty labels, each at most 50 characters (default: `[]`). |

## Features

### Dashboard Widget

The Reading widget provides an at-a-glance view of your queue:

- **Queue Stats**: Shows the unread count.
- **High Priority**: Highlights a high-priority item and the high-priority count when available.

### Queue Management

- **Quick capture** suggests a title from pasted link text, a readable URL path or the domain. It guesses common content types locally without fetching pages.
- **Up next** highlights a matching unread link in priority order. The row menu can cycle suggestions or snooze a link until local midnight. Density and snoozes are browser preferences.
- **Filters** cover status, type, tag and priority. Search also matches the URL, source and notes.

## Implementation Details

- **Icon**: `BookOpen`
- **Content Type**: `reading_item`
- **Location**: `src/modules/reading/`

### Components

- `AdminView.tsx`: Full management interface for adding and editing items.
- `PublicView.tsx`: Filterable view of shared reading items.
- `Widget.tsx`: Dashboard summary component.
- `utils.ts`: Contains domain extraction logic and priority styling maps.

### API example

Fetch reading records using the content API:

```bash
curl 'http://localhost:3091/api/content?module_type=reading_item'
```

Unauthenticated requests return public records only. An authenticated admin can add
`&is_public=true` to restrict the results to public records.
