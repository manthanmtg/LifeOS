# Whiteboard Module

The Whiteboard module provides a freeform visual thinking space within LifeOS,
powered by [Excalidraw](https://excalidraw.com/). It stores sketches,
diagrams, and hand-drawn notes as `whiteboard_note` documents in the shared
`content` collection.

## Overview

| Property           | Value                              |
| ------------------ | ---------------------------------- |
| Registry slug      | `whiteboard`                       |
| Content type       | `whiteboard_note`                  |
| Icon               | `PenLine`                          |
| Default visibility | Private (`defaultPublic: false`)   |
| Admin route        | `/admin/whiteboard`                |
| Public route       | `/whiteboard` for public documents |

## Data Schema

The module payload is validated by `WhiteboardNoteSchema` in
`src/lib/schemas.ts`.

| Field         | Type       | Rules                                                                                       |
| ------------- | ---------- | ------------------------------------------------------------------------------------------- |
| `name`        | `string`   | Required title, trimmed, 1–100 characters.                                                  |
| `description` | `string`   | Optional, trimmed, max 1000 characters.                                                     |
| `tags`        | `string[]` | Defaults to `[]`; max 20 trimmed, nonempty tags, max 50 characters each.                    |
| `is_favorite` | `boolean`  | Defaults to `false`.                                                                        |
| `color_label` | enum       | One of `none`, `red`, `blue`, `green`, `yellow`, `purple`, or `orange`; defaults to `none`. |
| `elements`    | `unknown`  | Excalidraw scene elements; defaults to an empty array.                                      |
| `app_state`   | `unknown`  | Persisted Excalidraw view and tool state; defaults to an empty object.                      |
| `files`       | `unknown`  | Excalidraw binary file map for embedded images; defaults to an empty object.                |

## Library and editor

Choose a blank canvas, mind map, flowchart or task board. Each starter creates a private board with editable Excalidraw elements. Duplicates also start private. Search titles, descriptions and tags in either layout. Filters narrow results by favorite, visibility or tag.

Open the board title in the editor to rename it or edit its description, tags and color label. Use Fit drawing to recenter the scene. Drawing changes autosave after 1.8 seconds of inactivity. Save or Ctrl/Cmd+S writes immediately. Back to boards waits for outstanding edits and keeps the editor open if a write fails.

- `Gallery.tsx` and `WhiteboardCard.tsx` render admin and public listings. `library.ts` defines the shared database projection for the public page and `/api/content?module_type=whiteboard_note&view=library`.
- `WhiteboardPreview.tsx` renders a schematic of up to 96 elements. Freehand paths are sampled, long text is shortened, and images use placeholders. Opening or duplicating a board fetches the complete record by id.
- `Workspace.tsx` hosts the on-demand editor or read-only public viewer. `Canvas.tsx` loads Excalidraw. `scene.ts` serializes scene saves and coalesces changes. Metadata and drawing updates use separate partial requests.
- The dashboard widget highlights the most recently updated favorite, falling back to the most recently updated board. The widget links to the board library at `/admin/whiteboard`.

## API Example

```bash
curl 'http://localhost:3091/api/content?module_type=whiteboard_note&is_public=true'
```

This reads public whiteboards. Creating, updating, or deleting a whiteboard
through the shared `/api/content` endpoints requires an authenticated admin
session and a same-origin `Origin` or `Referer` header.
