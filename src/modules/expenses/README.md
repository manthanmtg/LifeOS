# Expenses Module

The expenses module tracks day-to-day financial activity in the shared
`content` collection using `module_type: "expense"`. It supports both expenses
and income entries, then turns those records into a themeable dashboard, a
full filterable ledger, analytics charts, and an optional public read-only
view.

## Registration

| Field              | Value                                      |
| ------------------ | ------------------------------------------ |
| Registry slug      | `expenses`                                 |
| Content type       | `expense`                                  |
| Default visibility | Private                                    |
| Admin route        | `/admin/expenses`                          |
| Public route       | `/expenses` when records are marked public |
| Widget summary     | `/api/widgets/summary?module_type=expense` |

## Data Schema

`src/lib/schemas.ts` validates each payload with `ExpenseSchema`.

| Payload field         | Type                | Notes                                                                                       |
| --------------------- | ------------------- | ------------------------------------------------------------------------------------------- |
| `amount`              | positive number     | Required transaction amount.                                                                |
| `currency`            | ISO currency string | Three uppercase letters, defaults to `USD`.                                                 |
| `description`         | string              | Required, trimmed, 2-200 characters.                                                        |
| `merchant`            | string              | Optional merchant or payee, up to 100 characters.                                           |
| `account`             | enum                | `Cash`, `Debit Card`, `Credit Card`, `Bank Transfer`, `UPI`, or `Other`; defaults to `UPI`. |
| `category`            | string              | Required category name, up to 80 characters.                                                |
| `subcategory`         | string              | Optional finer-grained category, up to 80 characters.                                       |
| `tags`                | string array        | Up to 20 labels, each 1-50 characters; defaults to an empty array.                          |
| `date`                | ISO datetime string | Required transaction date.                                                                  |
| `type`                | enum                | `income` or `expense`; defaults to `expense`.                                               |
| `is_recurring`        | boolean             | Flags repeated activity; defaults to `false`.                                               |
| `recurring_source_id` | string              | Optional id of the recurring template that auto-posted this entry.                          |
| `receipt_url`         | URL string          | Optional receipt link supported by the schema.                                              |

## Architecture

Logic lives in hooks and pure lib modules; presentation is swappable:

```
hooks/    useExpenseData, useExpenseFilters, useExpenseStats, useRecurringSweep
lib/      stats, recurring, csv, format, settings-migration  (pure, unit-tested)
themes/   registry + calm/ ledger/ ops/ dashboards (pure presentation)
tabs/     DashboardTab (theme host), LedgerTab, AnalyticsTab, SettingsTab
```

Themes never fetch or compute — `DashboardTab` builds the view model and the
selected theme renders it. All colors use the app's semantic tokens, so the
three expense themes compose with every app theme.

## Admin Experience

`AdminView.tsx` loads data via `useExpenseData` (`/api/content?module_type=expense`),
normalizes settings through `lib/settings-migration.ts`, and renders four
dynamic tabs:

- **Dashboard** — the themed view. Month navigation (honoring the configured
  month start day), hero stats, category budget bars, account rollup, a
  recurring auto-post strip, a quick add bar, and the full entry form modal.
  When the viewed month has no entries, the list falls back to the latest
  overall activity.
- **Ledger** — the complete transaction list with combinable filters (search,
  type, category, subcategory, account, amount range, date range), active
  filter chips, 50-per-page "load more" pagination, inline edit, accessible
  delete confirmation, and CSV import/export. Import validates rows against
  schema rules and reports per-row errors before writing anything.
- **Analytics** — yearly income/expense/savings charts (Recharts), category
  pie with subcategory drill-down, tag grid, and a month-over-month
  comparison. The year selector derives from the data instead of being
  hardcoded.
- **Settings** — theme picker with all three looks, hierarchical
  categories & subcategories editor (with usage counts and a delete warning),
  overall + per-category budgets, and general config (default currency,
  default account, month start day, number format).

## Recurring Auto-Posting

Recurring templates live in the separate Recurring Expenses module
(`module_type: "recurring_expense"`). Templates with **Auto-post to Expenses**
enabled are materialized into `expense` entries by a lazy sweep:

1. When the dashboard mounts, `useRecurringSweep` calls
   `POST /api/expenses/auto-post`.
2. The route computes due periods per template since `next_renewal_date`
   (all billing cycles supported), creating one entry per period tagged with
   `recurring_source_id`.
3. Idempotency: the template records `last_auto_post.period_key`
   (e.g. `monthly:2026-11`); repeat sweeps are no-ops.
4. Catch-up is capped at **3 missed periods** per template; older gaps are
   counted as `skipped` and surfaced in the dashboard strip.
5. Failures are non-blocking — the dashboard renders with a warning chip.

No cron infrastructure is required; an external scheduler can optionally hit
the same endpoint. The route is admin-only (protected in `src/proxy.ts`).

## Widget Contract

`Widget.tsx` follows the dashboard widget contract by using `WidgetCard`,
`WidgetStat`, and `WidgetHighlight`. It fetches compact data from
`/api/widgets/summary?module_type=expense` instead of loading the full
collection, then shows current-month spending as the hero metric, budget
progress when a monthly budget is configured, otherwise the top spending
category, and a footer trend compared with last month.

## Public View

`PublicView.tsx` renders public expense records sorted newest first. It shows
a summary total, category totals, and up to 20 recent shared records. The
public view is read-only and only receives records exposed by the public
module route.

## Related Files

- `src/registry.ts` registers the module metadata.
- `src/lib/schemas.ts` owns `ExpenseSchema` and the recurring-template fields
  (`auto_post`, `last_auto_post`).
- `src/modules/expenses/lib/*` — pure logic with unit tests under
  `lib/__tests__/`.
- `src/modules/expenses/themes/__tests__/registry.test.tsx` — renders every
  theme against the same view model.
- `src/modules/expenses/__tests__/AdminView.test.tsx` — admin shell behavior.
