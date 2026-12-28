# Dashboard Components (`src/components/dashboard`)

Client-side building blocks for the `/admin` Bento Grid dashboard ([`src/app/admin/page.tsx`](../../app/admin/page.tsx)): single-link module widget tiles, interactive briefing panels, quick-capture dialog, layout editor, batched summary fetching, and the decorative time-of-day backdrop.

View configuration types and Zod validation live in [`src/lib/dashboard/settings.ts`](../../lib/dashboard/settings.ts). Module metadata comes from [`src/registry.ts`](../../registry.ts).

## File Map

| File                    | Exports                                                                         | Responsibility                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `WidgetCard.tsx`        | `default` (`memo(WidgetCard)`)                                                  | Single-link tile shell with header icon, `SkeletonBlock` loading state, and optional footer.         |
| `widget-primitives.tsx` | `WidgetStat`, `WidgetHighlight`, `WidgetMiniStats`, `WidgetList`                | Memoized, compact display primitives designed to keep controls out of single-link tiles.             |
| `useSummary.ts`         | `useSummary<T>(query, revision)`                                                | Batched, abort-safe hook wrapping [`fetchWidgetSummary`](../../lib/fetch-widget-summary.ts).         |
| `views.ts`              | `panels`, `label`, `view`, `defaults`, `ordered`, `size`, `spans`               | Default dashboard views, panel labels, desktop/mobile ordering, and responsive grid column spans.    |
| `Panels.tsx`            | `interval`, `Panel`, `useQueueVisibility`, `Queue`, `Recent`, `Review`, `Spend` | Interactive dashboard panels rendered alongside module tiles (never nested inside a `WidgetCard`).   |
| `Capture.tsx`           | `default` (`Capture`), `kinds`, `parseCapture`                                  | Native `<dialog>` quick-add modal with natural-language parsing for tasks, ideas, expenses, & loans. |
| `Editor.tsx`            | `Editor`, `control`, `type Visibility`                                          | In-page layout configuration UI for views, ordering, sizes, section headings, and widget visibility. |
| `Sky.tsx`               | `default` (`Sky`)                                                               | Decorative `aria-hidden` SVG landscape that shifts hue based on the local hour.                      |

## Architecture & Data Flow

```mermaid
flowchart LR
  Admin["src/app/admin/page.tsx"] --> Views["views.ts"]
  Admin --> Sky["Sky.tsx"]
  Admin --> Editor["Editor.tsx"]
  Admin --> Capture["Capture.tsx"]
  Admin --> Panels["Panels.tsx"]
  Admin --> Tiles["Module Widget.tsx tiles"]
  Tiles --> Card["WidgetCard.tsx + widget-primitives.tsx"]
  Tiles --> Summary["useSummary.ts"]
  Summary --> Batch["fetchWidgetSummary (20ms batch)"]
  Batch --> API["GET /api/widgets/summary"]
  Capture -->|todo / idea / expense| Content["POST /api/content"]
  Capture -->|lending| Lending["POST /api/lending"]
```

## Widget Tiles (`WidgetCard.tsx`, `widget-primitives.tsx`)

Interactive controls live in `Panels.tsx`, never inside a `WidgetCard` link.

- **`WidgetCard`** props:
  - `title: string`, `icon: LucideIcon`, `children: ReactNode`
  - `footer?: ReactNode`, `loading?: boolean`, `href?: string`, `className?: string`
  - `accentColor?: string` (defaults to `"accent"`; maps `"accent"`, `"success"`, `"warning"`, and `"danger"` to CSS variables and passes any other string through)
  - When `href` is set, wraps the card in `<Link prefetch={false} aria-label="Open ${title} module">`.
  - When `loading` is true, hides `children` and `footer` and renders a `role="status"` / `aria-busy="true"` pulse skeleton.
- **Primitives** (all `memo`-wrapped, using semantic colors `accent | warning | success | danger`):
  - `WidgetStat` — primary hero `value` and `label`.
  - `WidgetHighlight` — compact icon/text/optional `subtext` row with `variant?: "default" | SemanticColor`.
  - `WidgetMiniStats` — horizontal grid hard-capped at **3** cells (`stats.slice(0, 3)`).
  - `WidgetList` — compact row list hard-capped at **2** items (`items.slice(0, 2)`).

## Batched Summary Hook (`useSummary.ts`)

```tsx
const summary = useSummary<{ total: number; asOf: string }>(
  "module_type=expense",
  revision,
);
if (!summary)
  return (
    <WidgetCard title="Expenses" icon={Wallet} loading>
      {null}
    </WidgetCard>
  );
if (summary.error)
  return (
    <WidgetCard title="Expenses" icon={Wallet}>
      Unavailable
    </WidgetCard>
  );
```

- Passing `query = null` skips fetching.
- Delegates to `fetchWidgetSummary`, which batches concurrent calls over a 20 ms window and appends `&zone=<IANA>` for timezone-sensitive modules.
- Requires `data?.asOf` in the JSON response envelope; otherwise marks `{ error: true }`.
- Stale results from an earlier `query` or `revision` return `undefined` until the current request settles.

## Views & Grid Layout (`views.ts`, `Editor.tsx`)

- **Built-in panels**: `attention` (`Needs attention`), `spending` (`Spending`), `agenda` (`Coming up`), `recent` (`Continue`), and `review` (`Activity review`).
- **Default views** (`defaults(modules)`): `Today`, `Overview`, `Money`, `Wellness`, `Productivity`, and `Insights`.
- **Sizing**: `size(view, key)` defaults to `"wide"` for `review`, `"medium"` for other built-in panels, and `"small"` for module tiles. `spans` maps sizes to Tailwind grid classes:
  - `small`: `md:col-span-6 xl:col-span-4`
  - `medium`: `md:col-span-6`
  - `large`: `md:col-span-12 xl:col-span-8`
  - `wide`: `md:col-span-12`
- **Ordering**: `ordered(view, mobile)` applies `view.mobile` when `mobile` is true and populated, deduplicating and appending any newly present `view.items`.
- **`Editor`**: Manages up to 12 uniquely named views, greeting name (max 40 chars), per-item section titles (max 50 chars) and sizes, drag-and-drop plus pin/up/down/remove controls for desktop or phone order, view reset via `defaults(modules)`, and global module visibility toggles (`Visibility`).

## Interactive Panels (`Panels.tsx`)

- **`Panel`**: Accessible `<section aria-labelledby={useId()}>` surface container with optional `extra` header slot.
- **`useQueueVisibility(data, upcoming)`**: Persists snoozed/dismissed item IDs as `{ [id]: "YYYY-MM-DD" }` in `localStorage` under `dashboard.snoozed.agenda` or `dashboard.snoozed.attention`, pruning expired entries (`until < today`). Falls back to in-memory state if `localStorage` throws.
- **`Queue`**: Renders either `Coming up` (`upcoming = true`, `data.agenda`) or `Needs attention` (`upcoming = false`, `data.queue`). When more than 3 visible items exist, adds expand/collapse, a module `<select>` filter, and (for attention) `Overdue` / `Today` chips. Supports inline task completion (`item.task`), snoozing (`Until tomorrow` → `data.today`, `For a week` → `shift(data.today, 6)`, `Dismiss` → `"9999-12-31"`), and restoring hidden items.
- **`Recent`**: Lists up to 3 recently updated documents linking to `/admin/<module>?id=<id>`.
- **`Review`**: Displays period counters for enabled modules (`todo`, `ideas`, `fitness` workouts/minutes, `habits`) plus an activity bar chart over `step`-day `bins`.
- **`Spend`**: Renders a currency selector (when multiple currencies exist), cumulative period-over-period SVG chart, monthly budget progress bar (when `currency === preferred && budget > 0 && data.isMonth`), and expandable top categories with a linear month-end forecast (requires `isMonth`, `days >= 7 && days < cycleDays`, and at least 5 increasing days).

## Quick Capture & Sky (`Capture.tsx`, `Sky.tsx`)

- **`parseCapture(input, today, currency)`**: Parses `"Spent ₹450 on lunch"` (`expenses`), `"Lent ₹500 to Sam"` (`lending`), `"Idea: ..."` (`ideas`), and tasks with optional trailing `today`, `tomorrow`, or `next <weekday>` (`todo`).
- **`Capture`**: Filters `kinds` (`todo`, `ideas`, `expenses`, `lending`) to enabled modules (`lending` also requires `people`, loads borrowers from `GET /api/lending?borrowersOnly=1`, enforces `INR`, and posts paise to `POST /api/lending`). Other kinds post to `POST /api/content` with `is_public: false`. Generates a 24-hex-char client ID once per modal open for idempotent loan creation.
- **`Sky`**: Applies a `hue-rotate()` filter based on `hour` (`< 5 || >= 21` → `45deg`, `< 12` → `-28deg`, `< 17` → `165deg`, else `0deg`) to a cropped SVG mountain landscape.

## Tests

Run all focused unit tests in this directory:

```bash
NODE_ENV=test pnpm vitest run src/components/dashboard
```
