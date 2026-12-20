# Todo Module

Todo is the private quick-capture workspace for personal tasks and deadlines.

## Registry

| Field             | Value                               |
| ----------------- | ----------------------------------- |
| Slug              | `todo`                              |
| Content type      | `todo`                              |
| Module icon       | `CheckSquare`                       |
| Public by default | `false`                             |
| Tags              | `productivity`, `tasks`, `planning` |

## Data Schema

The module payload uses `TodoSchema` from `src/lib/schemas.ts`.

| Field          | Type                | Notes                                                            |
| -------------- | ------------------- | ---------------------------------------------------------------- |
| `title`        | `string`            | Required, trimmed, 1-200 chars                                   |
| `notes`        | `string`            | Optional, max 2000 chars                                         |
| `due_date`     | ISO datetime string | Optional deadline (`YYYY-MM-DD` input is converted to ISO in UI) |
| `priority`     | `low, medium, high` | Optional, displayed as `medium` when absent                      |
| `completed`    | `boolean`           | Defaults to `false`                                              |
| `completed_at` | ISO datetime string | Set when marking complete                                        |
| `order`        | `number`            | Optional ordering hint for client sort/state                     |

Example create payload:

```ts
await fetch("/api/content", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    module_type: "todo",
    is_public: false,
    payload: {
      title: "Draft project follow-up notes",
      notes: "Capture decisions from meeting",
      due_date: new Date("2026-05-22").toISOString(),
      priority: "high",
      completed: false,
    },
  }),
});
```

Example update payload:

```ts
await fetch("/api/content/:id", {
  method: "PUT",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    payload: {
      title: "Review architecture notes",
      notes: "Prioritized by impact",
      completed: true,
      completed_at: new Date().toISOString(),
      priority: "medium",
      due_date: undefined,
    },
  }),
});
```

## Admin View (`AdminView.tsx`)

`AdminView` shows the quick entry field above the task list.

- Enter a title and optionally choose a deadline and priority. Use New task to include notes.
- Search titles and notes. Filter by active, today, overdue, high priority or done.
- The default list orders open tasks by deadline with undated tasks last. Grid view uses the same order without section breaks. Other sorts are priority and newest first.
- The editor preserves existing timestamps and ordering metadata. Completion records the current time. Reopening clears the completion time.
- Confirm a single deletion and use Undo within five seconds to restore pending tasks. Clearing completed work requires confirmation and only targets visible results.
- Insights shows the last seven calendar days of completions, the share of stored tasks completed and the current overdue count.

## Widget (`Widget.tsx`)

The widget follows the dashboard widget contract and fetches compact summary data via:

```ts
GET /api/widgets/summary?module_type=todo
```

Expected response shape:

- `activeCount`
- `doneCount`
- `topActive` (`_id`, `title`)

The tile shows active task count as the hero metric and a rolling list of top active tasks.

## Public View

Todo currently has no `PublicView.tsx`, so it is private/admin-only.
