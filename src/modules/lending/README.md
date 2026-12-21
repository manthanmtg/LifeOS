# Lending Module

The Lending module records personal loans in INR (stored in integer paise) lent to contacts from the **People** module and tracks partial or full repayments over time. It stores loans in the shared `content` collection using the discriminator pattern (`module_type: "lending_loan"`) and renders as:

- Admin workspace at `/admin/lending` (`adminOnly: true`, `defaultPublic: false`)
- Embedded borrower loan section inside **People** contact profiles (`PersonLoans`)
- Admin bento-grid dashboard widget on `/admin`

## Runtime surface

| Surface            | Location                                         | Notes                                                                      |
| ------------------ | ------------------------------------------------ | -------------------------------------------------------------------------- |
| Registry entry     | `src/registry.ts`                                | `lending` slug -> `contentType: "lending_loan"`                            |
| Domain model & Zod | `src/modules/lending/model.ts`                   | Schemas, `outstanding()`, `parseAmount()`, `formatAmount`                  |
| Admin view         | `src/modules/lending/AdminView.tsx`              | Summary card, loan grid, and `LoanDialog`                                  |
| People integration | `src/modules/lending/PersonLoans.tsx`            | Embedded inside `PersonProfile` filtered by `personId`                     |
| Loan card          | `src/modules/lending/LoanCard.tsx`               | Progress bar, status badge, collapsible repayment history                  |
| Loan dialog        | `src/modules/lending/LoanDialog.tsx`             | Dual-mode modal for new loans and repayments                               |
| Dashboard widget   | `src/modules/lending/Widget.tsx`                 | Displays total outstanding INR, open/empty state, and error fallback       |
| API client & hook  | `src/modules/lending/client.ts`, `useLending.ts` | Fetches `/api/lending` and posts mutations                                 |
| Dedicated APIs     | `src/app/api/lending/route.ts`                   | `GET` loans + borrowers (`?person`, `?borrowersOnly=1`), idempotent `POST` |
| Repayments API     | `src/app/api/lending/[id]/repayments/route.ts`   | Optimistic CAS `POST` repayment append                                     |
| Widget summary API | `src/app/api/widgets/summary/route.ts`           | Aggregates `totalOutstanding` and `openCount`                              |
| CLI adapter        | `src/lib/cli/adapters/lending.ts`                | `list`, `get`, `create`, `update`, `delete`, `repay`, `borrowers`          |

## Data model (`module_type: "lending_loan"`)

All monetary values are stored in integer **paise** (`100 paise = ₹1.00`, max `100_000_000_000` paise). Loan payloads are validated by `LendingLoanSchema` in `src/modules/lending/model.ts` and registered under `lending_loan` in `SchemaRegistry` (`src/lib/schemas.ts`).

| Field           | Type          | Constraints / Notes                                                    |
| --------------- | ------------- | ---------------------------------------------------------------------- |
| `borrower_id`   | `string`      | Lowercase 24-hex ObjectId referencing a `person` document in `content` |
| `borrower_name` | `string`      | Trimmed, 1–100 chars; resolved from the `person` record on creation    |
| `principal`     | `number`      | Positive integer in paise (`<= 100_000_000_000`)                       |
| `lent_on`       | `string`      | ISO date (`YYYY-MM-DD`)                                                |
| `due_on`        | `string?`     | Optional ISO date (`YYYY-MM-DD`); must satisfy `due_on >= lent_on`     |
| `note`          | `string?`     | Optional trimmed string, max 500 chars                                 |
| `repayments`    | `Repayment[]` | Ordered/unique entries; total repaid must not exceed `principal`       |

Each entry in `repayments` matches `RepaymentSchema`:

| Field     | Type      | Constraints / Notes                                         |
| --------- | --------- | ----------------------------------------------------------- |
| `id`      | `string`  | UUID used as an idempotency key; unique within `repayments` |
| `amount`  | `number`  | Positive integer in paise (`<= 100_000_000_000`)            |
| `paid_on` | `string`  | ISO date (`YYYY-MM-DD`); must satisfy `paid_on >= lent_on`  |
| `note`    | `string?` | Optional trimmed string, max 500 chars                      |

### Guarded API lifecycle

Generic `/api/content` `POST` and `/api/content/[id]` `PUT`/`PATCH`/`DELETE` reject `lending_loan` with `400` so loans and repayments always pass through the dedicated lending routes (which enforce borrower lookup, idempotency, and balance checks). Unauthenticated `/api/content` reads are also guarded: `GET /api/content?module_type=lending_loan` returns `401`, unfiltered `GET /api/content` excludes `lending_loan`, and `GET /api/content/[id]` requires an admin session.

```mermaid
flowchart LR
  UI["AdminView / LoanDialog"] -->|"GET /api/lending"| API["/api/lending"]
  API -->|"Reads person + lending_loan"| DB[("MongoDB content")]
  UI -->|"POST /api/lending (client id)"| API
  UI -->|"POST /api/lending/[id]/repayments (UUID id)"| Repay["repayments route"]
  Repay -->|"CAS match on payload.repayments"| DB
  People["PersonProfile -> PersonLoans"] -->|"GET /api/lending?person=<id>"| API
```

## Features

### Admin & People behavior

- **Total outstanding hero**: Aggregates `principal - sum(repayments.amount)` across all loans in INR (`en-IN` currency formatting via `formatAmount()`).
- **People-backed borrowers**: `GET /api/lending` disambiguates duplicate contact names using `email`, `phone`, `company`, or the trailing 8 characters of `_id`. If no contacts exist in **People**, `AdminView` prompts the user to create one first.
- **Idempotent loan & repayment writes**: `LoanDialog` validates `due_on >= lent_on` before submitting new loans and checks `amount <= outstanding(loan)` for repayments. It generates a UUIDv4 operation ID on the first submission (using its first 24 hex characters without hyphens as the loan `id`, or the full UUID as the repayment `id`) and reuses it for retries in that modal session. Re-submitting identical payloads succeeds idempotently (`200`), while reusing an ID with different details returns `409`.
- **Optimistic concurrency on repayments**: `POST /api/lending/[id]/repayments` verifies `paid_on >= lent_on` and `amount <= outstanding(loan)`, then atomically pushes the repayment only if `payload.repayments` has not changed (up to 3 attempts).
- **Per-contact view**: `PersonLoans` renders inside `src/modules/people/components/PersonProfile.tsx` with the borrower's combined outstanding balance and individual `LoanCard` items.

### Dashboard widget

`src/modules/lending/Widget.tsx` queries:

- `GET /api/widgets/summary?module_type=lending_loan`

It renders within the `WidgetCard` contract (`href="/admin/lending"`):

- **Hero stat**: Formatted `totalOutstanding` in INR
- **Highlight**: When `openCount === 0`, renders `"No open loans"` (`default` variant) with subtext `"Open Lending to record or review loans"`; when `openCount > 0`, renders `"<N> open loan(s)"` (`accent` variant)
- **Error fallback**: Renders a `warning` `WidgetHighlight` with `"Unable to load lending summary"` if the summary request fails

## Usage examples

### Dedicated HTTP API

List loans and available borrowers (filter by `?person=<24-hex-id>`, or pass `?borrowersOnly=1` to skip loading loans):

```bash
curl -s http://localhost:3091/api/lending \
  -H 'Cookie: lifeos_token=<admin-jwt>'
```

Create a loan (`principal` is in paise; `id` is a 24-hex ObjectId):

```bash
curl -X POST http://localhost:3091/api/lending \
  -H 'Content-Type: application/json' \
  -H 'Cookie: lifeos_token=<admin-jwt>' \
  -d '{
    "id": "67f1a2b3c4d5e6f708192a3b",
    "borrower_id": "67f1a2b3c4d5e6f708192a00",
    "principal": 500000,
    "lent_on": "2026-12-01",
    "due_on": "2027-01-15",
    "note": "Travel split"
  }'
```

Record a partial repayment against an existing loan:

```bash
curl -X POST http://localhost:3091/api/lending/67f1a2b3c4d5e6f708192a3b/repayments \
  -H 'Content-Type: application/json' \
  -H 'Cookie: lifeos_token=<admin-jwt>' \
  -d '{
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "amount": 200000,
    "paid_on": "2026-12-10",
    "note": "UPI transfer"
  }'
```

### LifeOS CLI

```bash
lifeos list lending --filter status open --format json
lifeos run lending borrowers --format json
```
