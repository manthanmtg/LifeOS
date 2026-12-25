# Ideas Module

Capture private ideas at `/admin/ideas`. The Board, List and Review views share search, filters and editing controls. The dashboard links to `/admin/ideas?view=review` when there are active ideas.

## Data Schema

The module uses the `IdeaSchema` to structure payload data:

| Field                   | Type       | Description                                                             |
| ----------------------- | ---------- | ----------------------------------------------------------------------- |
| `title`                 | `string`   | **Required.** The title of the idea (max 200 chars).                    |
| `description`           | `string`   | Optional non-empty short description (max 1000 chars).                  |
| `notes`                 | `string`   | Optional non-empty expanded notes or scratchpad (max 5000 chars).       |
| `category`              | `string`   | Optional non-empty classification (max 50 chars).                       |
| `status`                | `enum`     | `"raw"` (default), `"exploring"`, or `"archived"`.                      |
| `tags`                  | `string[]` | Up to 20 non-empty tags, each at most 50 chars; defaults to `[]`.       |
| `priority`              | `enum`     | `"high"`, `"medium"`, or `"low"` (default `"medium"`).                  |
| `promoted_to_portfolio` | `boolean`  | Marks a portfolio candidate without publishing it; defaults to `false`. |
| `promoted_at`           | `string`   | Optional ISO datetime marking when promotion occurred.                  |
| `order`                 | `number`   | Optional non-negative integer sorting order for the Kanban board.       |

The registry maps `/admin/ideas` to `contentType: "idea"`, so admin CRUD calls read and write records through `/api/content?module_type=idea`. Dashboard summaries use `/api/widgets/summary?module_type=idea` and return compact counts instead of loading the full collection into the widget.

For example, fetch the public ideas feed with:

```bash
curl "http://localhost:3091/api/content?module_type=idea&is_public=true"
```

## Module Settings

Ideas stores UI preferences through `useModuleSettings("ideasSettings", ...)` in the global `system` config. Current settings are:

| Setting           | Default                                                       | Purpose                                           |
| ----------------- | ------------------------------------------------------------- | ------------------------------------------------- |
| `defaultStatus`   | `"raw"`                                                       | Status applied when a new idea form opens.        |
| `defaultPriority` | `"medium"`                                                    | Priority applied when a new idea form opens.      |
| `categories`      | `["Product", "Personal", "Research", "Business", "Creative"]` | Reusable category chips and datalist suggestions. |

Categories are normalized with `normalizeIdeaCategories`, which trims empty values and deduplicates case-insensitively before saving.

## Behavior

- Quick capture submits a title with the configured status and priority. New idea carries the draft into the full editor.
- Board shows Raw, Exploring and Archived columns. Drag handles reorder cards. The status selector also works on touch screens and in List and Review.
- Review includes every Raw and Exploring record in priority order, then by recency. Search covers titles, descriptions, notes, categories and tags.
- Mark for portfolio records the flag and timestamp and archives the idea. Publication is separate.
- Each confirmed deletion has its own five-second delay. Undo cancels the pending request. Failed deletions restore the card.
- The public gallery displays non-archived records from the public feed.
