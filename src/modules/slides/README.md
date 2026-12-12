# Slides

The Slides module in LifeOS lets you upload or link presentation decks, preview
them in cards, and present them from a full-screen viewer. The module stores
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

- Admin list, create, edit, publish/private toggle, and delete are handled by `src/modules/slides/AdminView.tsx`.
- Admin header stats display total decks, public count (`is_public`), and distinct folder count, with filtering by search text, format chips, and visibility chips.
- Public cards are rendered by `src/modules/slides/PublicView.tsx`, filtered to `is_public` records, using an accessible full-card button plus a dedicated `Present` button when `deck_url` is set.
- Dashboard Bento Grid widget reads `/api/widgets/summary?module_type=deck` from `src/modules/slides/Widget.tsx`.
- Supported formats are configured in `FORMATS` (`src/modules/slides/types.ts`):
  - `html`, `pdf`, `pptx`, `google_slides`, `reveal_js`, `url`.
- File uploads are accepted for:
  - `pdf`, `ppt`, `pptx`, `html`, `htm`
  - up to 10 MB (`10 * 1024 * 1024` bytes) each
  - files are converted with `FileReader.readAsDataURL()` and stored in `deck_url`, with `format` auto-selected from the file extension and `file_name` / `file_size` recorded on submit.
- Deck visibility is driven by payload `visibility` (`public`, `private`, `link_only`) and synced with API-level `is_public` when using admin controls (`visibility === "public"`). Public route rendering requires `is_public: true`.

## Features

- **Deck management**: Create, edit, delete, and toggle public/private deck visibility through `/api/content` with client-side tag validation (`<= 20` tags, `<= 50` chars each).
- **Live previews**: `DeckPreview` prefers `thumbnail_url`, falls back to a 25%-scaled iframe preview, and shows a `Presentation` icon when no `deck_url` is available.
- **Iframe sandboxing**: `getIframeSrc()` decodes uploaded `html` `data:` URLs as UTF-8 `srcDoc` content (`utils.ts`). `DeckPreview` renders `srcDoc` previews with an inert `sandbox=""`, while `SlideViewer` isolates `srcDoc` decks with `sandbox="allow-scripts"` (opaque origin, no `allow-same-origin`) and renders external `src` decks with `sandbox="allow-scripts allow-same-origin allow-forms allow-popups"`.
- **Presentation viewer**: `SlideViewer` locks body scroll, auto-hides floating header controls after 3 seconds of mouse inactivity, and supports arrow-key navigation, spacebar advance, click-side navigation (`< 30%` previous, `> 70%` next), `Escape` close/exit fullscreen, and `F` fullscreen toggle.
- **Organization**: Search includes title, description, tags, author, and topic; folder and tag chips (up to 3 visible plus overflow count) are shown on cards.
- **Embedding flag**: `embed_enabled` reveals the admin copy-embed action for deck records that should expose embed markup.
- **Dashboard summary**: The Bento Grid widget shows total decks plus the latest deck title and format.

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

| File              | Responsibility                                                                                |
| ----------------- | --------------------------------------------------------------------------------------------- |
| `AdminView.tsx`   | Admin CRUD, filters, upload handling, visibility toggles, and viewer launch.                  |
| `Widget.tsx`      | Dashboard Bento Grid tile using `WidgetCard`, `WidgetStat`, and `WidgetHighlight`.            |
| `PublicView.tsx`  | Public deck grid and full-screen viewer launch for public records.                            |
| `DeckPreview.tsx` | Thumbnail and iframe preview rendering.                                                       |
| `Viewer.tsx`      | Full-screen presentation viewer, keyboard controls, fullscreen state, and progress indicator. |
| `types.ts`        | Deck item type, format labels, visibility labels, and semantic style maps.                    |
| `utils.ts`        | URL/data URL to iframe source conversion helpers.                                             |
