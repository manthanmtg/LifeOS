# Slides

The Slides module in LifeOS lets you write Marp decks, upload files or link presentations, browse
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
- Write a Marp deck, add an HTTP(S) link or upload a Markdown, PDF, PowerPoint or HTML file up to 10 MB. Metadata edits keep the original file, size and filename. Tags are limited to 20 entries of 50 characters each.
- Publishing sets both `visibility` and `is_public`. Private and link-only decks require admin access. Copying embed code requires a public, embed-enabled deck. Embedded uploads include a copy of the file that stays available after unpublishing.
- The viewer supports previous and next deck controls, arrow keys, fullscreen (F) and Escape. Uploaded HTML runs in an opaque sandbox with scripts enabled. Its details preview disables scripts. PowerPoint uploads are available for download. External providers control whether their pages can be framed.

## Marp Markdown

Open **New deck → Marp** to edit the starter deck or paste Markdown. **Upload file** accepts UTF-8 `.md`, `.markdown` and `.marp` files, including `.marp.md`. Save the original Markdown and reopen it with **Edit**. A remote link is treated as a hosted presentation. Download remote Markdown first to edit it here.

```md
---
marp: true
theme: gaia
paginate: true
---

<!-- _class: lead invert -->

# A new direction

<!-- Introduce the project. -->

---

## Results

Energy is $E=mc^2$.
```

- Choose Default, Gaia or Uncover in the editor. Marp Core supports front matter, directives, scoped styles, backgrounds, tables, fenced code and math. Use HTTPS or embedded images. Local image paths do not travel with the file.
- The preview follows the cursor. In presentation mode, swipe, use the slide buttons or press arrow keys, Page Up/Down, Home or End. The header buttons still move between decks.
- **Notes** shows comments for the current slide in admin. **Publishing exposes the complete Markdown, including notes**, even though the public viewer hides that control.
- **MD** downloads the source. **HTML** downloads a scrollable presentation suitable for printing to PDF. Public embeds contain a rendered copy. Both omit speaker notes. External images and theme fonts may require network access.
- The browser loads Marp Core in a worker on demand. Rendered slides use a sandboxed iframe with scripts and raw HTML disabled. Only source is stored in `deck_url` as `data:text/markdown;base64,…`, so metadata listings stay compact.

## Data schema

`DeckSchema` (`src/lib/schemas.ts`) enforces constraints used by `/api/content` writes (`DeckUrlMaxLength = 14 * 1024 * 1024` chars to fit base64-encoded 10 MB uploads). For `marp` decks, `deck_url` must contain non-empty UTF-8 Markdown encoded as a base64 data URL.

| Field           | Type                                                                             | Notes                                                                              |
| --------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `title`         | `string`                                                                         | Required; trimmed, 1–200 chars.                                                    |
| `description`   | `string \| undefined`                                                            | Optional; trimmed, max 1,000 chars.                                                |
| `format`        | `"html" \| "pdf" \| "pptx" \| "google_slides" \| "reveal_js" \| "marp" \| "url"` | Defaults to `"url"`.                                                               |
| `visibility`    | `"public" \| "private" \| "link_only"`                                           | Defaults to `"private"`.                                                           |
| `tags`          | `string[]`                                                                       | Defaults to `[]`; up to 20 trimmed values, each 1–50 chars.                        |
| `author`        | `string \| undefined`                                                            | Optional; trimmed, 1–100 chars.                                                    |
| `topic`         | `string \| undefined`                                                            | Optional; trimmed, 1–100 chars.                                                    |
| `folder`        | `string \| undefined`                                                            | Optional; trimmed, 1–100 chars.                                                    |
| `deck_url`      | `string \| undefined`                                                            | Optional; trimmed valid HTTP(S) or `data:` URL, max `14 * 1024 * 1024` characters. |
| `file_name`     | `string \| undefined`                                                            | Optional; trimmed, 1–255 chars, no path separators or control chars.               |
| `file_size`     | `number \| undefined`                                                            | Optional; non-negative integer bytes.                                              |
| `thumbnail_url` | `string \| undefined`                                                            | Optional; trimmed valid URL, max 500 chars.                                        |
| `embed_enabled` | `boolean`                                                                        | Defaults to `false`.                                                               |

## Widget summary

`Widget.tsx` consumes the compact dashboard endpoint through the shared batching helper:

```ts
import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

const response = await fetchWidgetSummary(
  "/api/widgets/summary?module_type=deck",
);
const { data } = await response.json();
```

The tile shows the total deck count and the latest deck title and format. The helper batches concurrent widget requests and falls back to individual requests if batching fails.

The response’s `data` field has this shape:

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

| File                                             | Responsibility                                                                                |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `AdminView.tsx`                                  | Admin CRUD, filters, upload handling, visibility toggles, and viewer launch.                  |
| `DeckCard.tsx`, `DeckCover.tsx`                  | Gallery covers and list rows.                                                                 |
| `DeckForm.tsx`, `DeckDetails.tsx`                | Uploads, editing, sharing and deletion.                                                       |
| `library.ts`                                     | Filters, formatting, loading and embedding.                                                   |
| `Widget.tsx`                                     | Dashboard Bento Grid tile using `WidgetCard`, `WidgetStat`, and `WidgetHighlight`.            |
| `PublicView.tsx`                                 | Public deck grid and full-screen viewer launch for public records.                            |
| `MarpEditor.tsx`, `MarpStage.tsx`                | Source editing, preview, navigation, notes and downloads.                                     |
| `useMarp.ts`, `marp.worker.ts`, `marp-render.ts` | Debounced worker rendering and slide boundaries.                                              |
| `marp-source.ts`, `marp-document.ts`             | Markdown decoding and script-free slide documents.                                            |
| `DeckPreview.tsx`                                | Thumbnail and iframe preview rendering.                                                       |
| `Viewer.tsx`                                     | Full-screen presentation viewer, keyboard controls, fullscreen state, and progress indicator. |
| `types.ts`                                       | Deck item type, format labels, visibility labels, and semantic style maps.                    |
| `utils.ts`                                       | URL/data URL to iframe source conversion helpers.                                             |
