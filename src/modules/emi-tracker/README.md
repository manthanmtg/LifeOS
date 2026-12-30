# EMI Tracker

EMI Tracker is the private LifeOS debt workspace for loans, amortization
schedules, payments, rate changes, payoff simulation, and documents. The admin
experience uses two explicit modes: a full-width portfolio view for scanning all
loans, and a selected-loan workspace centered on the Payoff Runway.

## Registration

| Concern           | Value                          |
| ----------------- | ------------------------------ |
| Registry slug     | `emi-tracker`                  |
| Icon              | `Calculator`                   |
| Content type      | `emi_loan`                     |
| Admin route       | `/admin/emi-tracker`           |
| Info endpoint     | `/api/module-info/emi-tracker` |
| Public by default | `false`                        |

Loans are stored in the shared MongoDB `content` collection using the
Discriminator Pattern with `module_type: "emi_loan"` and validated by
`EmiLoanSchema` in [`../../lib/schemas.ts`](../../lib/schemas.ts).

## Current UX

- Portfolio mode uses the full module width with one primary `Add loan` action,
  a flat `PortfolioHero` summary band inside `BalancePanel`, shared filters,
  and portfolio loan cards.
- The portfolio summary emphasizes total outstanding, next EMI, monthly
  commitment, active/closed counts, and principal progress. Mixed-currency
  portfolios display `<N> currencies tracked` instead of converting or summing
  across currencies. Interest-saved context lives in selected-loan simulation
  and insights.
- Search plus `Active`, `Closed`, and `All` local filters are shared by
  portfolio mode and the wide selected-loan navigator. While loading, the
  loan list announces its status and uses four portfolio skeleton cards or
  three navigator skeleton cards, matching the corresponding grid layout.
- When viewing `Active` or `All` and closed loans exist, `AdminView` renders a
  collapsible `Closed loans` history panel (`aria-expanded`, with
  `aria-controls="closed-loans-panel"` only while expanded). It auto-expands
  when searching, filtering to `All`, or selecting a closed loan.
- Below `2xl`, selecting a loan replaces the portfolio view with the loan
  workspace and an explicit `Back to loans` action.
- At `2xl`, selected-loan mode adds a compact `288px` navigator beside the
  workspace. The navigator never contains the portfolio summary.
- Financial values render as exact, no-wrap tabular figures via
  `financialValueClass` in [`components/financial-value.ts`](components/financial-value.ts);
  they are not abbreviated or allowed to wrap one character per line.
- URL-backed workspace state is updated locally via
  `window.history.pushState` / `replaceState` (no full server re-render on
  loan/section switches), and switching loans resets the `main` scroll position:
  - `/admin/emi-tracker`
  - `/admin/emi-tracker?loan=<content-id>`
  - `/admin/emi-tracker?loan=<content-id>&section=insights`
- Five loan sections: `Overview`, `Insights`, `Schedule`, `Activity`,
  `Documents`. Heavy chart components are lazy-loaded via `next/dynamic`
  (`ssr: false`) with `SkeletonBlock` fallbacks (`LoanAnalysis` in
  `LoanDetails.tsx`, `PayoffChart` in `LoanOverviewTab.tsx`).
- `DocumentList.tsx` enforces `maxLength={200}` on document titles to match
  `EmiLoanSchema`, uses `aria-pressed` filter buttons, and exposes explicit
  `Open document` / `Delete document` labels.

## Data Schema

`payload` fields are validated by `EmiLoanSchema` in
[`../../lib/schemas.ts`](../../lib/schemas.ts).

| Field                                                                        | Constraints / Notes                                                                                                                                                               |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`, `lender_name`, `category`, `currency`                               | Loan identity and grouping (`title` max 200, optional `lender_name` max 200, `category` max 100 default `"Loan"`, `currency` defaults to `"INR"`).                                |
| `principal`, `tenure_months`, `monthly_emi`                                  | Core positive schedule inputs (`tenure_months` is an integer). `monthly_emi` is authoritative.                                                                                    |
| `interest_type`, `annual_interest_rate`, `rate_adjustments`                  | `"fixed"` (default) or `"floating"`, rate `>= 0`; adjustments store `effective_date`, rate, optional `note` (max 2000).                                                           |
| `processing_fee_amount`, `processing_fee_percent`, `processing_fee_financed` | Optional fee handling (`amount >= 0`, `percent` `0..100`, `financed` defaults to `false`).                                                                                        |
| `start_date`, `first_due_date`, `due_day_of_month`                           | ISO date-time inputs; `due_day_of_month` is an integer constrained to `1..28` (default `5`).                                                                                      |
| `recast_strategy`                                                            | `"keep_tenure_adjust_emi"` (default) or `"keep_emi_adjust_tenure"`.                                                                                                               |
| `payments`                                                                   | `emi` / `prepayment` entries with `date`, positive `amount`, optional `note` (max 2000), optional `receipt_url` (HTTP/HTTPS, max 2048).                                           |
| `documents`                                                                  | `sanction_letter`, `noc`, `interest_certificate`, or `other` (default); `title` (1..200 chars), `url` (valid HTTP(S) or `data:` URL, max 2048), optional `issued_at`, `added_at`. |
| `status`, `closed_at`                                                        | `"active"` (default), `"closed"`, or `"archived"`, with optional ISO `closed_at`.                                                                                                 |

## Dashboard Widget

[`Widget.tsx`](Widget.tsx) renders the Bento Grid dashboard tile via
`WidgetCard` (`href="/admin/emi-tracker"`) following the Widget Contract.

- Fetches `/api/widgets/summary?module_type=emi_loan&decimals=<dec>&currency=<cur>`
  through `fetchWidgetSummary` (with `AbortController` cleanup).
- The summary handler in
  [`../../app/api/widgets/summary/route.ts`](../../app/api/widgets/summary/route.ts)
  excludes `payload.documents` and `payload.payments.receipt_url` and returns:
  - `activeCount` — number of active loans
  - `outstandingByCurrency` — per-currency outstanding balances (displays index `0`)
  - `nearest` — `{ title, due } | null` for the earliest upcoming installment
- Renders a `WidgetStat` balance headline and a `WidgetHighlight` row
  (`danger` when overdue, `warning` when due within 3 days, `accent` when no
  active loans, or a warning fallback when the request fails).

## Calculation Boundary

[`lib/emi-utils.ts`](lib/emi-utils.ts) remains the amortization boundary. Key
exports include `computeEmiFromFormula`, `computeSchedule`,
`getOutstandingAsOf`, `getEffectiveLoanStatus`, `getLoanCards`,
`calculateQuickStats`, `calculateTotalInterestSavedAcrossAll`, `formatMoney`,
`roundTo`, `amountInWords`, `toDateInputValue`, `parseDateInputToISO`, `toCSV`,
`downloadTextFile`, and `exportSchedulePDF`.

[`lib/emi-view-model.ts`](lib/emi-view-model.ts) is presentation-only. It
exports `buildPortfolioViewModel` and `buildLoanWorkspaceViewModel` on top of
the schedule utilities so UI components do not duplicate financial logic.

## Key Components & Files

| File                                                                     | Purpose                                                                                          |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| [`AdminView.tsx`](AdminView.tsx)                                         | Fetching, URL state, filters, closed-loans panel, editor state, shell.                           |
| [`Widget.tsx`](Widget.tsx)                                               | Dashboard Bento Grid tile consuming `/api/widgets/summary`.                                      |
| [`types.ts`](types.ts)                                                   | Shared TypeScript interfaces (`EmiLoan`, `EmiTrackerSettings`, `ScheduleRow`, `ScheduleResult`). |
| [`info.md`](info.md)                                                     | Short in-app module guide served by `/api/module-info/emi-tracker`.                              |
| [`components/BalancePanel.tsx`](components/BalancePanel.tsx)             | Shared ink-panel hero container used by `PortfolioHero` and `LoanDetails`.                       |
| [`components/PortfolioHero.tsx`](components/PortfolioHero.tsx)           | Full-width portfolio summary band and principal dial.                                            |
| [`components/LoanFilters.tsx`](components/LoanFilters.tsx)               | Shared search and status segmented control (`toolbar` / `navigator`).                            |
| [`components/LoanList.tsx`](components/LoanList.tsx)                     | Portfolio and navigator loan collections with empty states.                                      |
| [`components/LoanCard.tsx`](components/LoanCard.tsx)                     | Portfolio/navigator loan records with selected semantics and category icons.                     |
| [`components/LoanDetails.tsx`](components/LoanDetails.tsx)               | Selected-loan workspace, five-section navigation, lazy `LoanAnalysis`.                           |
| [`components/PayoffRunway.tsx`](components/PayoffRunway.tsx)             | Accessible start/today/payoff timeline.                                                          |
| [`components/LoanOverviewTab.tsx`](components/LoanOverviewTab.tsx)       | Extra-payment simulator, results, lazy `PayoffChart`, and loan terms.                            |
| [`components/PayoffChart.tsx`](components/PayoffChart.tsx)               | Recharts baseline vs. simulated closing balance area chart.                                      |
| [`components/LoanAnalysis.tsx`](components/LoanAnalysis.tsx)             | Composition bar, balance trend, and cost summary.                                                |
| [`components/ScheduleTable.tsx`](components/ScheduleTable.tsx)           | Desktop/tablet table plus CSV/PDF exports.                                                       |
| [`components/ScheduleCards.tsx`](components/ScheduleCards.tsx)           | Mobile grouped amortization cards with "Show more".                                              |
| [`components/ActivityTab.tsx`](components/ActivityTab.tsx)               | Payments and rate-history nested section.                                                        |
| [`components/PaymentList.tsx`](components/PaymentList.tsx)               | Payment/prepayment records with visible delete actions.                                          |
| [`components/RateAdjustmentList.tsx`](components/RateAdjustmentList.tsx) | Floating-rate timeline records.                                                                  |
| [`components/DocumentList.tsx`](components/DocumentList.tsx)             | Filterable document cards, `maxLength={200}` title input, file handling.                         |
| [`components/EmiEntryDialog.tsx`](components/EmiEntryDialog.tsx)         | Responsive dialog/sheet shell.                                                                   |
| [`components/LoanEditor.tsx`](components/LoanEditor.tsx)                 | Three-step create/edit flow preserving nested arrays.                                            |
| [`components/financial-value.ts`](components/financial-value.ts)         | `loanDate` UTC formatter and `financialValueClass` container-query sizing.                       |

## Example Usage

Fetch loans or create a loan via `/api/content` (authenticated admin session
required for mutations):

```bash
# List loans
curl -s "/api/content?module_type=emi_loan"

# Create a loan
curl -s -X POST "/api/content" \
  -H "Content-Type: application/json" \
  -d '{
    "module_type": "emi_loan",
    "is_public": false,
    "payload": {
      "title": "Home Loan",
      "lender_name": "HDFC Bank",
      "category": "Home",
      "currency": "INR",
      "principal": 2500000,
      "tenure_months": 240,
      "interest_type": "floating",
      "annual_interest_rate": 8.75,
      "monthly_emi": 22093,
      "start_date": "2026-01-01T00:00:00.000Z",
      "due_day_of_month": 5
    }
  }'

# Compact widget summary
curl -s "/api/widgets/summary?module_type=emi_loan&decimals=2&currency=INR"
```

## Tests

Focused EMI verification:

```bash
pnpm test src/modules/emi-tracker
```

Full repository verification:

```bash
pnpm check
```

The EMI suite covers schedule utilities (`__tests__/emi-utils.test.ts` and
`lib/__tests__/emi-utils.test.ts`), view-model parity (`emi-view-model.test.ts`),
`Widget.test.ts` and `Widget.render.test.tsx`, `AdminView` portfolio/selected
modes and closed-loans panel semantics, shared filters, `PortfolioHero`
mixed-currency behavior, `PayoffRunway` accessibility, `ScheduleCards`
progressive loading, `DocumentList` labels/filters, `EmiEntryDialog`,
`LoanDetails`, and `LoanEditor` payload preservation.
