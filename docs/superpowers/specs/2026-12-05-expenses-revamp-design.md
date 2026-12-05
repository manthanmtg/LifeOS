# Expenses Module Revamp — Design

Date: 2026-12-05
Status: Approved design, pending implementation plan

## Goal

Full overhaul of the Expenses module: a switchable three-theme dashboard, real
month navigation and filtering, category budgets, recurring auto-posting,
CSV import, a complete paginated ledger, quick add, and proper
category/subcategory management — with all business logic extracted into
testable hooks and pure functions.

## Current State

- `src/modules/expenses/` (~2,400 lines): Dashboard/Analytics/Settings tabs,
  ExpenseForm, ExpenseList, ExpenseMetrics.
- Dashboard is fixed to the current month, caps the list at 15 recent entries,
  and uses hardcoded filter chips (Income/Food/Housing/Travel/Tech).
- Single global `monthlyBudget`; no category budgets. No month navigation.
- `is_recurring` exists on the expense payload but has no UI or automation.
- Logic (stats math, filtering, CSV export) is inline in presentation files.
- Related modules that must be respected, not rewritten:
  - `recurring-expenses` module (`module_type: recurring_expense`,
    `RecurringExpenseSchema` in `src/lib/schemas.ts`) with billing cycles and
    `next_renewal_date`.
  - `expense-spaces` module (independent trackers) — out of scope.

## Requirements

- Functional: month navigation; combinable filters; category budgets;
  recurring auto-posting; CSV import/export; full paginated ledger; quick add;
  hierarchical categories/subcategories; theme switcher with 3 themes.
- Non-functional: themes consume shared hooks (no duplicated logic); all pure
  logic unit-tested; semantic color tokens only (app theme compatibility);
  accessibility parity with current module (tabs, labels, keyboard focus).
- Compatibility: existing expense records untouched; settings auto-migrate;
  existing tests keep passing.

## Decisions And Answers

- Revamp scope: all of the above (visual, UX, features). → Full overhaul.
- Visual direction: all three mockup directions, switchable in Settings.
- Recurring model: full auto-posting. Implemented as a lazy server sweep
  (`POST /api/expenses/auto-post`) triggered on dashboard load — no cron
  dependency; optional external cron may hit the same endpoint.
- Theme architecture: Approach 1 — theme registry with shared headless hooks;
  each theme is a pure presentation layer.
- Default theme: `calm`.

## Proposed Design

### Folder structure (`src/modules/expenses/`)

```
expenses/
├── AdminView.tsx              # thin shell: tabs + theme wiring only
├── hooks/
│   ├── useExpenseData.ts      # fetch + create/update/delete + refetch
│   ├── useExpenseFilters.ts   # search + filter state → filtered list
│   ├── useExpenseStats.ts     # period stats, budgets, wallet rollups
│   └── useRecurringSweep.ts   # triggers auto-post sweep on dashboard mount
├── lib/                       # pure functions, unit-testable, no React
│   ├── stats.ts               # period totals, trends, burn rate, budgets
│   ├── recurring.ts           # due-period computation, period keys, cap
│   ├── csv.ts                 # export + import parsing/validation
│   ├── format.ts              # moved from components/types.ts
│   └── settings-migration.ts  # normalize old settings → new shape
├── themes/
│   ├── registry.ts            # themeId → { label, Dashboard component }
│   ├── ledger/  calm/  ops/   # one Dashboard component per theme
├── tabs/
│   ├── LedgerTab.tsx          # new
│   ├── AnalyticsTab.tsx       # refactored onto lib/stats.ts
│   └── SettingsTab.tsx        # extended (see below)
├── components/                # shared building blocks (form, rows, filters)
├── Widget.tsx                 # light polish; contract unchanged
└── PublicView.tsx             # light polish
```

Rules:

- Themes never fetch or compute. Each renders a view model provided by the
  hooks; a theme receives `month`, `stats`, `budgets`, `entries`, `recurring`,
  and callbacks.
- Analytics and Settings are shared across themes (mockups covered the
  dashboard). Themes may be extended to other tabs later without logic changes.
- All colors use semantic tokens (`accent`, `success`, `danger`, `warning`,
  `zinc-*`) so expense themes compose with app themes in `globals.css`.

### Data model changes (all backward-compatible, optional/defaulted)

| Schema                   | Change                                                                                                                                                                                                                                                  |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ExpenseSchema`          | + `recurring_source_id: string` optional — set on auto-posted entries                                                                                                                                                                                   |
| `RecurringExpenseSchema` | + `auto_post: boolean` default `false`; + `last_auto_post: { period_key: string, posted_at: string }` optional                                                                                                                                          |
| `ExpenseSettings`        | + `theme: "calm" \| "ledger" \| "ops"` default `"calm"`; + `categoryBudgets: Record<string, number>` default `{}`; + `monthStartDay: number` default `1`; + `categories: Array<{ name: string; subcategories: string[] }>` (migrated from flat strings) |

`settings-migration.ts` normalizes old shapes (flat `string[]` categories →
objects with empty subcategory lists) on read; unknown fields preserved.
`monthlyBudget`, `defaultCurrency`, `numberFormat` kept; `defaultAccount` is
new (defaults to `UPI`, matching the schema default).

### Tabs

**Dashboard** (themed): month navigation (prev/next arrows + year/month
jump), hero stats (income/spent/net + trend vs prior month), category budget
bars from `categoryBudgets` (warning color + caption when over), account
rollup, recurring-due strip, Quick Add bar (amount + description + category,
saves with defaults: today's date, default account, type=expense), full
ExpenseForm via modal for detailed entry.

**Ledger (new)**: complete transaction table with combinable filters — date
range, month picker, category, subcategory (cascading from category),
account, type, amount range, free-text search — active-filter chips +
clear-all. Sorted date desc, paginated 50/page with "load more". Inline
edit/delete with an accessible confirmation flow (replaces `confirm()` /
`alert()`). CSV import: paste or file drop, column auto-mapping (defaults to
the export format, editable once), preview with per-row validation, then
batch import via `POST /api/content` with progress and a per-row error report
(imported X of Y).

**Analytics**: existing Recharts charts (yearly income/expense/savings,
category, tags) refactored onto `lib/stats.ts`, plus subcategory drill-down
on the category chart and a month-over-month comparison.

**Settings** (grouped sections):

- Theme: picker with three live previews, persisted.
- Categories & Subcategories: hierarchical editor; deleting a category warns
  when entries use it; entries are never deleted — they show as orphaned and
  count under "Other".
- Budgets: overall monthly budget + per-category inputs with "% of monthly
  total" hints.
- General: default currency, number format (western/indian), default account,
  month-start day (default 1).

### Recurring auto-posting

1. Dashboard mount → `useRecurringSweep` fires `POST /api/expenses/auto-post`
   once per mount.
2. Route loads active `recurring_expense` records with `auto_post: true`.
3. For each template, computes due periods since `next_renewal_date` using
   its `billing_cycle` (monthly/weekly/yearly/quarterly/daily) and billing day.
4. Creates one `expense` entry per due period: dated to the template's billing
   day, tagged `recurring_source_id`, `is_recurring: true`, using the
   template's category/account defaults.
5. Stores `last_auto_post.period_key` (e.g. `monthly:2026-11`) — repeat sweeps
   are no-ops (idempotent).
6. Catch-up capped at 3 missed periods per template; older gaps are reported
   in the response (`skipped`) and surfaced in the UI as "N skipped periods".
7. Failures are non-blocking: dashboard renders normally with a warning chip.

### API routes

| Route                     | Method              | Purpose                                              |
| ------------------------- | ------------------- | ---------------------------------------------------- |
| `/api/expenses/auto-post` | POST                | Lazy recurring sweep; returns created/skipped counts |
| `/api/content` (existing) | GET/POST/PUT/DELETE | All expense CRUD, ledger import rows                 |

`/api/expenses` added to the middleware's admin-only API family list
(`src/proxy.ts`) with same-origin CSRF validation (already generic for
non-GET).

### Error handling

- Shared fetch helper returning `{ ok, data, error }`; inline banners with
  retry, no bare `alert()`.
- Import validates client-side before writing; failing rows skipped and
  reported.
- Deleting a used category requires explicit confirm explaining orphaning.

## Files To Change

| File                                                                                | Action        | Change                                                                     |
| ----------------------------------------------------------------------------------- | ------------- | -------------------------------------------------------------------------- |
| `src/lib/schemas.ts`                                                                | Modify        | Add optional fields to `ExpenseSchema` and `RecurringExpenseSchema`        |
| `src/proxy.ts`                                                                      | Modify        | Protect `/api/expenses` family                                             |
| `src/app/api/expenses/auto-post/route.ts`                                           | Create        | Lazy sweep route                                                           |
| `src/modules/expenses/AdminView.tsx`                                                | Modify        | 4 tabs, hook wiring, theme selection                                       |
| `src/modules/expenses/hooks/*`                                                      | Create        | Data, filters, stats, sweep hooks                                          |
| `src/modules/expenses/lib/*`                                                        | Create        | stats, recurring, csv, format, settings-migration                          |
| `src/modules/expenses/themes/*`                                                     | Create        | Registry + calm/ledger/ops dashboards                                      |
| `src/modules/expenses/tabs/LedgerTab.tsx`                                           | Create        | Ledger + filters + import/export                                           |
| `src/modules/expenses/tabs/DashboardTab.tsx`                                        | Modify        | Becomes theme host / view-model builder                                    |
| `src/modules/expenses/tabs/AnalyticsTab.tsx`                                        | Modify        | Refactor onto lib/stats.ts, subcategory drill-down                         |
| `src/modules/expenses/tabs/SettingsTab.tsx`                                         | Modify        | Theme picker, categories/subcats, budgets, general                         |
| `src/modules/expenses/components/*`                                                 | Modify        | Form (subcat + recurring fields), rows, filter bar; extract format helpers |
| `src/modules/expenses/components/types.ts`                                          | Modify        | Types updated; move helpers into lib/                                      |
| `src/modules/expenses/Widget.tsx`                                                   | Modify        | Light polish, contract unchanged                                           |
| `src/modules/expenses/PublicView.tsx`                                               | Modify        | Light polish                                                               |
| `src/modules/expenses/README.md`                                                    | Modify        | Update docs                                                                |
| Tests under `src/modules/expenses/__tests__/`, `lib/__tests__/`, `hooks/__tests__/` | Create/Modify | Unit + component coverage                                                  |

## Implementation Phases

### Phase 1 — Foundation (lib + hooks + schema)

1. Add schema fields (`recurring_source_id`, `auto_post`, `last_auto_post`).
2. Create `lib/` (stats, recurring, csv, format, settings-migration) with unit
   tests; move helpers out of `components/types.ts`.
3. Create hooks (`useExpenseData`, `useExpenseFilters`, `useExpenseStats`)
   and rewire current tabs onto them (no visual change yet).

### Phase 2 — Theme system + Dashboard

4. Build theme registry and the three dashboards consuming the shared view
   model; add theme picker to Settings; default `calm`.
5. Month navigation, category budget bars, quick add bar.

### Phase 3 — Recurring auto-posting

6. `/api/expenses/auto-post` route + `useRecurringSweep` + recurring-due strip
   - middleware protection + settings toggle per template.

### Phase 4 — Ledger tab

7. Ledger tab: filters, pagination, inline edit/delete, CSV import/export.

### Phase 5 — Analytics + Settings + polish

8. Analytics refactor + subcategory drill-down + MoM comparison.
9. Categories/subcategories editor, budgets section, general section.
10. Widget/PublicView polish; README update; full `pnpm check`.

## Testing Plan

| Test       | File                                                            | Purpose                                                          |
| ---------- | --------------------------------------------------------------- | ---------------------------------------------------------------- |
| Unit       | `src/modules/expenses/lib/__tests__/stats.test.ts`              | totals, trends, zero-division, month boundaries                  |
| Unit       | `src/modules/expenses/lib/__tests__/recurring.test.ts`          | all cycles, period-key idempotency, 3-period cap                 |
| Unit       | `src/modules/expenses/lib/__tests__/csv.test.ts`                | export/import round-trip, malformed rows                         |
| Unit       | `src/modules/expenses/lib/__tests__/settings-migration.test.ts` | old → new settings shapes                                        |
| Component  | `src/modules/expenses/__tests__/`                               | themes render same view model; ledger filters; quick add payload |
| Regression | existing tests                                                  | AdminView, Widget, ExpenseForm a11y updated & passing            |
| Gate       | `pnpm check`                                                    | lint, typecheck, build, test                                     |

## Edge Cases

- Zero-expense months: trends and burn rate handle division by zero (show "—").
- Month navigation into months with no data: empty states per theme.
- Duplicate sweeps (double mount, retries): period keys make them no-ops.
- Template edited mid-cycle: next period uses new values; past posted entries
  are never retro-edited.
- DST/timezones: period math uses local calendar dates (UTC ISO strings on the
  wire, matching existing schema behavior).
- Import with currency mismatch vs settings currency: allowed, schema-validated.
- Category budget > 0 with zero entries: 0% progress, no warning.

## Risks And Mitigations

- Auto-post duplicates → idempotent period keys + cap + response reporting.
- Large imports → client-side batching with progress; schema validation first.
- Theme drift → view model contract typed; component tests render all three.
- tsc OOM → keep `include` narrow (already configured); lazy-load tabs/themes.

## Rollout And Rollback

Single branch, admin-only module, no destructive migration. Rollback = revert
branch; old settings auto-migrate forward only and remain readable by older
code because unknown fields are ignored and flat-category consumers are
updated in the same change.

## Non-Goals

- Multi-currency conversion or FX rates.
- Receipt OCR/scanning (receipt stays a URL field).
- Recurring Expenses module UI revamp (only the two new fields).
- Expense Spaces changes.
- Server cron wiring (endpoint documented for optional external cron).
