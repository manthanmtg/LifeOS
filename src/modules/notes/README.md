# Notes Module

The Notes module stores private Markdown notes with rich-text editing, `[[Note name]]` cross-links, file attachments, revision history, and quick capture. It uses the shared `content` collection via the discriminator pattern (`module_type: "note"`, `is_public: false`) and is strictly admin-only (`adminOnly: true`, `defaultPublic: false`).

## Runtime surface

| Surface            | Location                               | Notes                                                                     |
| ------------------ | -------------------------------------- | ------------------------------------------------------------------------- |
| Registry entry     | `src/registry.ts`                      | `notes` slug -> `contentType: "note"`, `adminOnly: true`                  |
| Domain model & Zod | `src/modules/notes/model.ts`           | `NoteInput`, `NoteUpdate`, `NoteAppend`, `NoteSchema`, `RevisionSchema`   |
| Persistence store  | `src/modules/notes/store.ts`           | `createNote()`, `loadNote()`, `changeNote()`, `namedWrite()` unique index |
| Admin view         | `src/modules/notes/AdminView.tsx`      | `All` / `Dashboard` / `Trash` views, search, tag filter, focus mode       |
| Editor & autosave  | `src/modules/notes/Editor.tsx`         | Rich-text/Markdown toggle, toolbar actions, history modal, attachments    |
| Rich text editor   | `src/modules/notes/RichEditor.tsx`     | TipTap (`StarterKit`, `TableKit`, `TaskList`/`TaskItem`, `Markdown`)      |
| Draft hook         | `src/modules/notes/useDraft.ts`        | Serialized optimistic saves (600 ms debounce), `note-appended` sync       |
| Quick capture      | `src/modules/notes/QuickCapture.tsx`   | Appends a paragraph via Command Palette (`Cmd+K` / `Ctrl+K`)              |
| Dashboard widget   | `src/modules/notes/Widget.tsx`         | Active note count + up to 2 dashboard-selected titles (pinned first)      |
| API client helpers | `src/modules/notes/client.ts`          | `request()`, `sendNote()` (attaches `If-Match` version header)            |
| Dedicated API      | `src/app/api/notes/route.ts`           | `GET` list/revisions/files, `POST` create/update/append/trash/attach      |
| Widget summary API | `src/app/api/widgets/summary/route.ts` | Returns `{ total, selected }` for `module_type=note`                      |
| CLI adapter        | `src/lib/cli/adapters/notes.ts`        | `list`, `get`, `create`, `update`, `append`                               |
| In-app help        | `src/modules/notes/info.md`            | Served to the module info drawer via `/api/module-info/notes`             |
| Tests              | `src/modules/notes/__tests__/`         | `draft.test.tsx` (plus `src/lib/cli/__tests__/notes.test.ts`)             |

## Data model (`module_type: "note"`)

Payloads are validated by `NoteSchema` in `src/modules/notes/model.ts` and registered under `note` in `SchemaRegistry` (`src/lib/schemas.ts`).

| Field       | Type       | Constraints / Defaults                                                                                                        |
| ----------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `name`      | `string`   | Trimmed, 1–120 chars; disallows `\r`, `\n`, `[`, `]`; unique by `noteKey(name)`                                               |
| `body`      | `string`   | Markdown content, max 60,000 chars (default `""`)                                                                             |
| `tags`      | `string[]` | Up to 20 trimmed tags, 1–40 chars each, no commas or newlines (default `[]`)                                                  |
| `pinned`    | `boolean`  | Floats note to the top of lists and dashboard widget selection (default `false`)                                              |
| `dashboard` | `boolean`  | Includes note in the bento-grid widget selection (default `false`)                                                            |
| `trashed`   | `boolean`  | Soft-delete flag; trashed notes keep their reserved `noteKey` (default `false`)                                               |
| `files`     | `File[]`   | Up to 50 entries `{ id: uuid, name: trimmed 1..255 (no path separators or control chars), size: int > 0 }`; total max `8 MiB` |

Document-level fields managed by `src/modules/notes/store.ts` (excluded from compact list projections via `compact = { blobs: 0, revisions: 0 }`):

- `noteKey`: `name.trim().normalize("NFC").toLowerCase()`, enforced by a unique partial index on `{ module_type: "note" }`.
- `revisions`: Rolling array of up to `HISTORY_LIMIT` (`20`) snapshots `{ date, name, body, tags }`, pushed whenever `name`, `body`, or `tags` changes.
- `blobs`: Map of attachment UUID to base64-encoded file bytes.

### Guarded API lifecycle

`src/proxy.ts` gates `/api/notes` behind admin auth. Generic `/api/content` hides `note` records from unauthenticated `GET` requests (omits `blobs`/`revisions` and attaches `version` for authenticated reads) and rejects `POST`/`PUT`/`PATCH`/`DELETE` with `400` (`"Use the Notes API."`). Updates to existing note content require an exact `If-Match` version digest (`conditionFilter` optimistic concurrency) and return `409` on stale versions or name conflicts.

```mermaid
flowchart LR
  UI["AdminView / Editor"] -->|"GET /api/content?module_type=note"| Content["/api/content"]
  UI -->|"POST /api/notes (+ If-Match)"| NotesAPI["/api/notes"]
  Quick["QuickCapture (Cmd+K)"] -->|"GET /api/content/[id] + POST /api/notes"| NotesAPI
  Quick -.->|"note-appended event"| UI
  NotesAPI -->|"namedWrite + conditionFilter"| DB[("MongoDB content")]
  CLI["lifeos CLI"] -->|"createNotesAdapter()"| DB
```

## Read-only sharing

A signed-in admin can create one active link per note. `/api/notes/shares?id=<id>` accepts GET to retrieve the current link, POST with `If-Match` and a future ISO `expiresAt`, and DELETE with the link's `revision`. The UI defaults to 24 hours. The server derives the URL using `JWT_SECRET` and stores only a revision, expiry and token hash in `noteShare`. Sharing leaves the note private and does not change its autosave version.

The public route `/shared/notes/[token]` checks the token, expiration, module and trash state on each request. It renders the current title and body. It omits attachments, tags and revision history. Wiki references remain plain text. Keep bearer URLs out of access logs. Backups omit sharing state and imports discard it. Trashing a note clears its link in the same database update. The eight-second **Undo** action restores only the note.

## Features

- **Dual editing modes**: Edit visually in TipTap rich text (headings, lists, task lists, code blocks, tables) or toggle to raw Markdown.
- **Serialized autosave (`useDraft`)**: Debounces edits by 600 ms and guarantees only one request consumes a note `version` at a time. Edits made while a save is in flight flush against the newly returned version. A `beforeunload` listener warns when unsaved edits remain.
- **Wiki-style links**: `referencePattern` (`/\[\[([^[\]\n]{1,120})\]\]/g`) extracts unique note references via `references(body)` and resolves them case-insensitively with `noteKey()`. Renaming a note does not rewrite references in other notes.
- **Quick capture**: Opened from the Command Palette (`Cmd+K` / `Ctrl+K`), `QuickCapture` fetches `/api/notes`, reads the target note's current `version` from `/api/content/[id]`, appends a paragraph (`\n\n`-separated), and dispatches a `note-appended` window event so an open editor syncs cleanly when idle.
- **Focus mode**: Expands the editor to a full-viewport overlay (`Escape` exits).
- **Attachments**: Uploaded via `multipart/form-data` (`file` field) to `POST /api/notes?id=<id>`, capped at 50 files and `MAX_FILES_BYTES` (8 MiB) per note (HTTP `413` above `MAX_FILES_BYTES + 4096`). Downloads via `GET /api/notes?id=<id>&file=<uuid>` send `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, and `Cache-Control: private, no-store`.
- **Version history**: `GET /api/notes?id=<id>` returns the last 20 revisions newest-first. Restoring a revision updates `name`, `body`, and `tags` while preserving current attachments and dashboard flags.
- **Trash & restore**: Trashing sets `payload.trashed = true` and keeps the unique `noteKey` reserved so restoring never collides. Trashed notes must be restored before editing.

### Dashboard widget

`src/modules/notes/Widget.tsx` fetches:

- `GET /api/widgets/summary?module_type=note`

It follows the `WidgetCard` contract (`href="/admin/notes?dashboard=1"` when selected notes exist, otherwise `href="/admin/notes"`):

- **Hero stat (`WidgetStat`)**: Total count of active (non-trashed) notes
- **List (`WidgetList`)**: Up to 2 titles with `payload.dashboard === true` (sorted by `pinned` desc, `updated_at` desc), or a contextual empty state (`"Notes unavailable"`, `"Create your first note"`, or `"Choose notes with the dashboard icon"`)

## Usage examples

### Dedicated HTTP API

List active note IDs and names (used by Quick Capture):

```bash
curl -s http://localhost:3091/api/notes \
  -H 'Cookie: lifeos_token=<admin-jwt>'
```

Create a note:

```bash
curl -X POST http://localhost:3091/api/notes \
  -H 'Content-Type: application/json' \
  -H 'Cookie: lifeos_token=<admin-jwt>' \
  -d '{
    "name": "Weekly review",
    "body": "# Priorities\n\n- Check [[Launch]]",
    "tags": ["planning"],
    "dashboard": true
  }'
```

Append text or update fields (requires the latest `version` in `If-Match`):

```bash
curl -X POST 'http://localhost:3091/api/notes?id=<note-id>' \
  -H 'Content-Type: application/json' \
  -H 'If-Match: <version>' \
  -H 'Cookie: lifeos_token=<admin-jwt>' \
  -d '{ "action": "append", "input": { "text": "Follow up on QA." } }'
```

Supported JSON `action` values for `POST /api/notes?id=<note-id>` are `update`, `append`, `trash`, `restore`, and `remove` (`{ "action": "remove", "file": "<uuid>" }`). Send `multipart/form-data` with a `file` field to attach a file.

Fetch revision history or download an attachment:

```bash
curl -s 'http://localhost:3091/api/notes?id=<note-id>' \
  -H 'Cookie: lifeos_token=<admin-jwt>'

curl -OJ 'http://localhost:3091/api/notes?id=<note-id>&file=<file-uuid>' \
  -H 'Cookie: lifeos_token=<admin-jwt>'
```

### LifeOS CLI

```bash
lifeos create notes --name "Launch" --body "# Plan" --tag work --tag team --format json
lifeos list notes --filter search plan --filter tag work --format json
lifeos get notes "$id" --format json
lifeos update notes "$id" --version "$version" --pinned true --dashboard true --format json
lifeos run notes append "$id" --version "$new_version" --text "Ready for review" --format json
```
