# Compass Module

Compass is the private planning board for project navigation, current focus, and directional work. It stores each task as a `compass_task` document in the shared `content` collection and renders a kanban-style admin workspace at `/admin/compass`.

## Registry

| Field             | Value                                         |
| ----------------- | --------------------------------------------- |
| Slug              | `compass`                                     |
| Content type      | `compass_task`                                |
| Icon              | `Map`                                         |
| Public by default | `false`                                       |
| Tags              | `planning`, `focus`, `projects`, `navigation` |

## Data Schema

The payload is validated by `CompassTaskSchema` in `src/lib/schemas.ts`.

| Field           | Type                                                | Notes                                                            |
| --------------- | --------------------------------------------------- | ---------------------------------------------------------------- |
| `title`         | `string`                                            | Required, trimmed, 1-200 characters.                             |
| `status`        | `"backlog" \| "in_progress" \| "review" \| "done"`  | Defaults to `backlog`.                                           |
| `description`   | `string`                                            | Optional markdown-friendly task details, max 2000 characters.    |
| `comments`      | `{ text, created_at }[]`                            | Task-level activity notes. `created_at` must be an ISO datetime. |
| `checklist`     | `{ id, text, completed, description?, comments }[]` | Subtasks with optional descriptions and nested activity.         |
| `category_tags` | `string[]`                                          | Up to 20 trimmed tags, each 1-50 characters.                     |
| `priority`      | `"p1" \| "p2" \| "p3" \| "p4" \| "p5"`              | Defaults to `p3`.                                                |
| `target_date`   | `string`                                            | Optional ISO datetime.                                           |
| `links`         | `{ label, url }[]`                                  | Reference links with validated URLs.                             |

Example create request:

```ts
await fetch("/api/content", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    module_type: "compass_task",
    is_public: false,
    payload: {
      title: "Plan Q2 roadmap",
      status: "backlog",
      comments: [],
      checklist: [],
      category_tags: ["roadmap"],
      priority: "p3",
      links: [],
    },
  }),
});
```

## Board and list

The admin loads the private collection once through `/api/content?module_type=compass_task`. New tasks, saved edits and confirmed deletions update the local collection after the server acknowledges them. Failed moves retain the original status. A failed initial load offers a retry.

The board fits four columns on wide screens, two on tablets and a single stack on phones. The list groups compact rows by status. Use the move control on any device or drag between columns. Both workspace deletion and dragging to the delete area require confirmation.

Search matches titles, descriptions, tags and checklist text. Combine search with priority, tag and sorting controls. Focus Mode shows work in progress and sets the initial status for new tasks. Links with `?id=` open the matching task once.

## Workspace

Opening a task loads the editor on demand. It supports Markdown, task and subtask comments, checklist import and reordering, priority, date, tags and HTTP(S) links. Post comments and add tags, links and checklist entries with their individual controls.

Accepted edits are debounced for 650 ms. Writes run sequentially and the editor waits for pending changes before closing. On failure the draft remains available for correction, retry or explicit discard. Analytics counts successful workspace saves through the content API, including status and checklist changes. Task IDs and checklist values stay out of metrics.

## Metrics and dashboard

Completion measures finished tasks across the board. Attention counts distinct unfinished tasks that are P1, in review, due through today or in progress with no update for more than seven calendar days. Overdue and Due today use the target calendar date and exclude finished work.

The dashboard briefing links open P1 tasks, reviews and deadlines directly to their workspace. Inactivity is a board-only signal. The compact widget reads `/api/widgets/summary?module_type=compass_task` and shows in-progress, review, open P1 and total counts.
