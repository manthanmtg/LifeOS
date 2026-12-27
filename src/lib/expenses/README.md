# Expenses Library (`src/lib/expenses`)

The `src/lib/expenses` directory owns recurring expense schedule persistence, optimistic-concurrency CRUD, lazy category migration, and idempotent auto-posting into the `content` collection using the discriminator pattern (`module_type: "expense_schedule"` and `"expense"`).

## File Map

| File                | Responsibility                                                                      | Key exports                                                                                                                                                                                                      |
| ------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schedules.ts`      | Schedule CRUD, version checks, `pending_post` edit guards, and category migration   | `ScheduleInput`, `ScheduleDocument`, `ExpenseScheduleRecord`, `scheduleCategories`, `migrateScheduleCategory`, `listExpenseSchedules`, `createExpenseSchedule`, `updateExpenseSchedule`, `deleteExpenseSchedule` |
| `post-recurring.ts` | Two-phase batch reservation and idempotent recurring expense posting into `content` | `postRecurringExpenses`                                                                                                                                                                                          |

## Consumers

- [`src/app/api/expenses/schedules/route.ts`](../../app/api/expenses/schedules/route.ts) — `GET`, `POST`, `PUT`, and `DELETE` endpoints for schedule management (returns `409` when version/lock checks fail).
- [`src/app/api/expenses/auto-post/route.ts`](../../app/api/expenses/auto-post/route.ts) — `POST` endpoint invoking `postRecurringExpenses` and recording `"auto_post"` analytics when `result.created > 0`.
- [`src/lib/cli/adapters/expenses.ts`](../cli/adapters/expenses.ts) — CLI adapter sharing the same schedule CRUD and auto-post functions.
- [`src/modules/expenses/tabs/DashboardTab.tsx`](../../modules/expenses/tabs/DashboardTab.tsx) and [`src/modules/expenses/tabs/SchedulesTab.tsx`](../../modules/expenses/tabs/SchedulesTab.tsx) — UI consumers of `ExpenseScheduleRecord`.

## Data Contract

Schemas are defined in [`src/lib/schemas.ts`](../schemas.ts) under `EXPENSE_SCHEDULE_TYPE = "expense_schedule"`.

| Schema                       | Type / constraints                                                                                                                                                                                                                                                                                 |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ExpenseScheduleInputSchema` | `z.strictObject` picking `description`, `amount`, `currency`, `merchant`, `account`, `category`, `subcategory` from `ExpenseSchema`, plus `billing_cycle` (`"daily" \| "weekly" \| "monthly" \| "quarterly" \| "yearly"`), `next_date` (`z.iso.date()`), and `active` (`boolean`, default `true`). |
| `ExpenseScheduleSchema`      | Extends `ExpenseScheduleInputSchema` with `billing_day` (integer `1..31`).                                                                                                                                                                                                                         |
| `ExpensePostingBatchSchema`  | `z.strictObject` with `id` (`z.uuid()`), `dates` (1–3 `z.iso.datetime()` strings), `next_date` (`z.iso.date()`), and `skipped` (non-negative int).                                                                                                                                                 |

`ExpenseScheduleRecord` exposes `{ id, version, ...input, billing_day, posting_pending }` where `version` maps to `doc.updated_at` and `posting_pending` is `Boolean(doc.pending_post)`.

## Schedule CRUD & Concurrency (`schedules.ts`)

- **Optimistic locking**: `updateExpenseSchedule` and `deleteExpenseSchedule` match `{ _id, module_type: "expense_schedule", updated_at: version, pending_post: { $exists: false } }`. Invalid `ObjectId`s, stale versions, or schedules with a reserved `pending_post` batch return `null` (mapped to HTTP `409` by the API route).
- **Monotonic timestamps**: Updates advance `updated_at` to `new Date(Math.max(Date.now(), Date.parse(version) + 1)).toISOString()` so rapid sequential edits always change the `version` token.
- **Stable `billing_day`**: `createExpenseSchedule` derives `billing_day` from `next_date`. `updateExpenseSchedule` preserves the existing `billing_day` when both `next_date` and `billing_cycle` are unchanged, and recalculates it otherwise.
- **Private by default**: Created schedule documents always set `is_public: false`.
- **Lazy category migration**: `listExpenseSchedules` and `postRecurringExpenses` load normalized categories from `system` (`_id: "global"`, field `expenseSettings`) via `scheduleCategories`, then call `migrateScheduleCategory` to canonicalize `payload.category` and `payload.subcategory`. Migrations skip any document with a `pending_post` batch and guard against concurrent edits using `updated_at`. If the conditional update loses a race, `listExpenseSchedules` re-reads the current document from MongoDB.

## Idempotent Auto-Posting (`post-recurring.ts`)

`postRecurringExpenses(db, now = new Date())` scans active `expense_schedule` documents and returns `{ created, skipped, failed }`.

```mermaid
flowchart LR
  Load["Find active expense_schedule docs"] --> Migrate["migrateScheduleCategory"]
  Migrate --> Check["Reuse pending_post or computeDuePeriods (cap=3)"]
  Check --> Reserve["Atomic $set pending_post (when updated_at matches)"]
  Reserve --> Upsert["Upsert expense docs with deterministic SHA-256 _id"]
  Upsert --> Advance["$set payload.next_date, bump updated_at, $unset pending_post"]
```

Key guarantees:

- **Two-phase reservation**: Before inserting any ledger rows, a batch (`id`, `dates`, `next_date`, `skipped`) is atomically stored under `pending_post`. Concurrent schedule edits/deletes are blocked while `pending_post` exists, and a later retry resumes the exact reserved batch.
- **Period capping**: Uses `computeDuePeriods` from [`src/modules/expenses/lib/recurring.ts`](../../modules/expenses/lib/recurring.ts), which caps each sweep at `3` posted periods and reports older missed periods in `skipped`.
- **Deterministic `_id`**: Each generated `expense` document derives its 24-hex-char `ObjectId` from the first 24 hex characters of `SHA-256("expense:" + sourceId + ":" + YYYY-MM-DD)`. Upserts use `$setOnInsert` with `is_public: false`, `tags: ["recurring"]`, `is_recurring: true`, and `recurring_source_id: source`.
- **Race tolerance**: Duplicate-key (`11000`) errors during concurrent upserts are tolerated only when a document with the same `_id` and `payload.recurring_source_id` already exists; otherwise the error is rethrown.
- **Isolation on failure**: Each template runs inside its own `try/catch`; errors increment `result.failed` and log only the template ID without aborting other schedules.
- **Skip accounting**: `result.skipped` is incremented only when advancing the schedule clears the matching `pending_post.id`.

## Example Usage

### Trigger Auto-Post & Manage Schedules

```ts
import {
  createExpenseSchedule,
  listExpenseSchedules,
  updateExpenseSchedule,
} from "@/lib/expenses/schedules";
import { postRecurringExpenses } from "@/lib/expenses/post-recurring";

const created = await createExpenseSchedule(db, {
  description: "Cloud Hosting",
  amount: 24,
  currency: "USD",
  account: "Checking",
  category: "Utilities",
  billing_cycle: "monthly",
  next_date: "2026-12-01",
  active: true,
});

const sweep = await postRecurringExpenses(db);
// { created: 1, skipped: 0, failed: 0 }

const [latest] = await listExpenseSchedules(db);
if (latest && !latest.posting_pending) {
  await updateExpenseSchedule(db, latest.id, latest.version, {
    description: latest.description,
    amount: 29,
    currency: latest.currency,
    account: latest.account,
    category: latest.category,
    billing_cycle: latest.billing_cycle,
    next_date: latest.next_date,
    active: latest.active,
  });
}
```

## Verification

Unit tests live in `src/lib/expenses/__tests__/`:

- `schedules.test.ts` — CRUD lifecycle, version conflict checks, `pending_post` guards, `billing_day` handling, and category migration
- `post-recurring.test.ts` — batch reservation, deterministic IDs, retry resumption, race tolerance, and skip/failure accounting

```bash
pnpm test src/lib/expenses/__tests__
```
