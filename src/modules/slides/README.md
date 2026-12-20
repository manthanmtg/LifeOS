# Slides

The Slides module in LifeOS lets you upload or link presentation decks, browse
them in a gallery or list, and present them from a full-screen viewer. The module stores
deck metadata in the shared `content` collection with `module_type = "deck"` and
is registered under the `slides` module slug.

## Where it lives

- **Module slug**: `slides`
- **Admin route**: `/admin/slides`
- **Content type**: `deck`
- **Registry key**: `slides`
- **Schema key**: `DeckSchema` in `src/lib/schemas.ts`
- **Payload type**: `DeckItem` in `src/modules/slides/types.ts`
- **Public route**: `/slides` (via `src/app/[module]/page.tsx` + `PublicModuleClient`)

## Module behavior

- The admin gallery and list use `GET /api/content?module_type=deck&view=library`. This projection and the server-rendered public library omit `payload.deck_url`. Browsing uses lazy thumbnails or illustrated covers. Opening, editing or managing a deck retrieves its full record by ID.
- Search covers titles, tags, authors, topics, descriptions, filenames and folders. Combine it with folder, format and visibility filters. Sort by title, creation date or last update.
- Add an HTTP(S) link or upload a PDF, PowerPoint or HTML file up to 10 MB. Metadata edits keep the original file, size and filename. Tags are limited to 20 entries of 50 characters each.
- Publishing sets both `visibility` and `is_public`. Private and link-only decks require admin access. Copying embed code requires a public, embed-enabled deck. Embedded uploads include a copy of the file that stays available after unpublishing.
- The viewer supports previous and next deck controls, arrow keys, fullscreen (F) and Escape. Uploaded HTML runs in an opaque sandbox with scripts enabled. Its details preview disables scripts. PowerPoint uploads are available for download. External providers control whether their pages can be framed.

## Data schema

`DeckSchema` (`src/lib/schemas.ts`) enforces constraints used by `/api/content` writes (`DeckUrlMaxLength = 14 * 1024 * 1024` chars to fit base64-encoded 10 MB uploads).

| Field           | Type                                                                   | Notes                                                           |
| --------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------- |
| `title`         | `string`                                                               | Required; trimmed, 1–200 chars.                                 |
| `description`   | `string \| undefined`                                                  | Optional; trimmed, max 1,000 chars.                             |
| `format`        | `"html" \| "pdf" \| "pptx" \| "google_slides" \| "reveal_js" \| "url"` | Defaults to `"url"`.                                            |
| `visibility`    | `"public" \| "private" \| "link_only"`                                 | Defaults to `"private"`.                                        |
| `tags`          | `string[]`                                                             | Defaults to `[]`; up to 20 trimmed values, each 1–50 chars.     |
| `author`        | `string \| undefined`                                                  | Optional; trimmed, 1–100 chars.                                 |
| `topic`         | `string \| undefined`                                                  | Optional; trimmed, 1–100 chars.                                 |
| `folder`        | `string \| undefined`                                                  | Optional; trimmed, 1–100 chars.                                 |
| `deck_url`      | `string \| undefined`                                                  | Optional; trimmed valid URL, max `14 * 1024 * 1024` characters. |
| `file_name`     | `string \| undefined`                                                  | Optional; trimmed, 1–255 chars.                                 |
| `file_size`     | `number \| undefined`                                                  | Optional; non-negative integer bytes.                           |
| `thumbnail_url` | `string \| undefined`                                                  | Optional; trimmed valid URL, max 500 chars.                     |
| `embed_enabled` | `boolean`                                                              | Defaults to `false`.                                            |

## Widget summary

`Widget.tsx` consumes the compact dashboard endpoint:

```ts
await fetch("/api/widgets/summary?module_type=deck");
```

Expected response shape:

```ts
interface DeckSummary {
  total: number;
  publicDecks: number;
  uniqueTopics: number;
  latest: {
    payload: {
      title: string;
      format: string;
    };
    created_at: string;
  } | null;
}
```

## API interaction examples

Create a public deck:

```ts
await fetch("/api/content", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    module_type: "deck",
    is_public: true,
    payload: {
      title: "Project Architecture",
      description: "Review notes for Q2 roadmap.",
      format: "google_slides",
      visibility: "public",
      tags: ["architecture", "roadmap", "planning"],
      author: "Jane Doe",
      deck_url: "https://docs.google.com/presentation/d/e/.../embed",
      embed_enabled: true,
    },
  }),
});
```

Toggle an existing item to public/private:

```ts
await fetch(`/api/content/${deckId}`, {
  method: "PUT",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    is_public: true,
    payload: {
      ...deck.payload,
      visibility: "public",
    },
  }),
});
```

Fetch public slides for `/slides`:

```ts
await fetch("/api/content?module_type=deck&is_public=true");
```

## File map

| File                              | Responsibility                                                                                |
| --------------------------------- | --------------------------------------------------------------------------------------------- |
| `AdminView.tsx`                   | Admin CRUD, filters, upload handling, visibility toggles, and viewer launch.                  |
| `DeckCard.tsx`, `DeckCover.tsx`   | Gallery covers and list rows.                                                                 |
| `DeckForm.tsx`, `DeckDetails.tsx` | Uploads, editing, sharing and deletion.                                                       |
| `library.ts`                      | Filters, formatting, loading and embedding.                                                   |
| `Widget.tsx`                      | Dashboard Bento Grid tile using `WidgetCard`, `WidgetStat`, and `WidgetHighlight`.            |
| `PublicView.tsx`                  | Public deck grid and full-screen viewer launch for public records.                            |
| `DeckPreview.tsx`                 | Thumbnail and iframe preview rendering.                                                       |
| `Viewer.tsx`                      | Full-screen presentation viewer, keyboard controls, fullscreen state, and progress indicator. |
| `types.ts`                        | Deck item type, format labels, visibility labels, and semantic style maps.                    |
| `utils.ts`                        | URL/data URL to iframe source conversion helpers.                                             |
