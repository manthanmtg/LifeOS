# Expense Spaces Helpers (`src/lib/expense-spaces`)

Shared validation, analytics, reporting, PDF export, document filename, and public share helpers backing the Expense Spaces module, its API routes, the CLI adapter, and cross-module document validation.

See [Expense Spaces Module README](../../modules/expense-spaces/README.md) for product-level module registration, Discriminator Pattern storage, and payload schemas.

## Overview

| File                   | Runtime     | Role                                                                                                 |
| ---------------------- | ----------- | ---------------------------------------------------------------------------------------------------- |
| `validation.ts`        | Isomorphic  | Name/date/regex normalization, taxonomy invariants, currency lock check, and query filter parsing.   |
| `analytics.ts`         | Isomorphic  | Pure in-memory analytics aggregation across one or all expense spaces for a single currency.         |
| `document-filename.ts` | Isomorphic  | Extension splitting and safe filename validation (reused by Warranty and Insurance documents).       |
| `share-token.ts`       | Node.js     | HMAC-derived share tokens (43-char full and 6-char short), SHA-256 digests, format checks, nonces.   |
| `server.ts`            | Server-only | Receipt collection, bulk-edit DTO projection, distinct-value aggregation, admin check, error logs.   |
| `report.ts`            | Server-only | Report builder, `Intl.NumberFormat` money formatting, breakdowns, and deterministic PDF filename.    |
| `report-pdf.ts`        | Server-only | A4 PDF renderer built on `jsPDF` and `jspdf-autotable` with ledger, breakdowns, and page footers.    |
| `public-share.ts`      | Server-only | Security headers, generic 404 helper, and active share lookup in `expense_space_shares` + `content`. |

`server.ts`, `report.ts`, `report-pdf.ts`, and `public-share.ts` declare `import "server-only"`. `share-token.ts` depends on `node:crypto` without `server-only` so unit tests and Node handlers can import it directly. `validation.ts` references `import("mongodb").Sort` strictly as a type and is safe in client components alongside `analytics.ts` and `document-filename.ts`.

## Data Flow

```mermaid
flowchart LR
  AdminUI["Expense Spaces UI"] -->|validation / filename| API["/api/expense-spaces/*"]
  CLI["CLI adapter (src/lib/cli/adapters/expense-spaces.ts)"] -->|validation / analytics / report / pdf| Content[("MongoDB: content")]
  API -->|server / validation / analytics / report| Content
  API -->|share-token| Shares[("MongoDB: expense_space_shares")]
  PublicRoute["/shared/expense-space/[token]"] -->|public-share| Shares
  PublicRoute -->|public-share| Content
  WarrantyInsurance["Warranty & Insurance"] -->|document-filename| Docs["Document uploads & renames"]
```

## Validation & Query Parsing (`validation.ts`)

- **`ENTRY_SORTS`** — maps `"date-desc"`, `"date-asc"`, `"amount-desc"`, `"amount-asc"`, and `"paid-to-asc"` to MongoDB `Sort` specs with deterministic `_id` tie-breakers.
- **`ExpenseSpaceQueryError`** — typed error thrown for invalid filter parameters or oversized search text.
- **`normalizeDisplayName(value)` / `normalizeName(value)`** — trims and collapses internal whitespace; `normalizeName` also lowercases with `"en-US"` locale for case-insensitive grouping and uniqueness checks.
- **`isCalendarDate(value)`** — validates strict `YYYY-MM-DD` strings and rejects impossible dates (e.g., `2026-02-30`) via UTC round-trip.
- **`escapeRegex(value)`** — rejects inputs over 100 characters with `ExpenseSpaceQueryError`, then escapes regex metacharacters.
- **`validateTaxonomySelection(categories, categoryId, subcategoryId?, { allowInactive? })`** — ensures the category exists, verifies the subcategory belongs to that category (reporting mismatches separately), and blocks archived selections unless `allowInactive` is `true`.
- **`findTaxonomyRemovalConflicts(previous, next, used)`** — returns human-readable conflict messages when an edit attempts to remove a category or subcategory still referenced by entries (suggesting archiving instead).
- **`currencyChangeError(currentCurrency, nextCurrency, entryCount)`** — blocks currency changes once `entryCount > 0`.
- **`parseExpenseEntryFilters(params)`** — parses `page`, `page_size` (capped at `EXPENSE_SPACE_MAX_PAGE_SIZE`), `date_from`, `date_to` (rejects reversed ranges), `sort`, `search` (max 100 chars), `paid_to` (max 120 chars), `category_id` / `subcategory_id` (UUID v1–v8), and `payment_method` (`EXPENSE_PAYMENT_METHODS`).

## Analytics (`analytics.ts`)

`calculateExpenseSpaceAnalytics({ scope, currency, spaceId?, dateFrom?, dateTo?, spaces, entries })`:

- Filters entries to the matching parent `spaceKey`, exact `currency`, optional `spaceId` (when `scope === "space"`), and inclusive `dateFrom` / `dateTo` bounds.
- Aggregates `totals` (`amount`, `count`, `average`), `by_space`, `by_category`, `by_subcategory` (keyed on normalized category + `\u0000` + subcategory), `by_paid_to` (top 10), `by_payment_method`, `by_month` (ascending `YYYY-MM`), and `largest_expenses` (top 10 by amount desc, date desc, id asc).
- Uses `normalizeDisplayName` / `normalizeName` so equivalent names merge cleanly across spaces. Unknown or missing taxonomy/payment fields map to `"Unknown category"`, `"Unknown subcategory"`, `"No subcategory"`, and `"Not specified"`.

## Reports & PDF Rendering (`report.ts`, `report-pdf.ts`)

- **`formatExpenseReportMoney(amount, currency, numberFormat)`** — formats whole-unit currency using `en-IN` for `"indian"` and `en-US` for `"western"`.
- **`buildExpenseSpaceReport({ space, entries, generatedAt })`** — sorts the ledger newest-first (`date` desc, `_id` desc), computes total/count/average and optional `budgetPercent` (current month only when `budget.cadence === "monthly"`, otherwise full space total), and produces category, subcategory, payee, payment method, and ascending monthly breakdowns.
- **`createExpenseSpaceReportFilename(spaceName, generatedAt)`** — returns `expense-space-<slug>-<YYYY-MM-DD>.pdf`, falling back to `"report"` if the slug is empty.
- **`renderExpenseSpaceReportPdf(report)`** — renders an uncompressed A4 PDF (`Uint8Array`) using `jsPDF` + `jspdf-autotable`: page 1 holds the header and expense ledger; subsequent pages hold category, subcategory, top 10 payee, payment method, and monthly breakdowns, plus per-page footer timestamps and page numbers. Replaces a leading `₹` with `INR ` because the built-in Helvetica font lacks the rupee glyph.

## Server Utilities (`server.ts`)

- **`entryReceipts(payload)`** — returns normalized receipt attachments combining `payload.receipts` and legacy single `payload.receipt`.
- **`bulkExpenseEntry(entry)`** — projects a `ContentDocument<ExpenseSpaceEntryPayload>` to a `BulkExpenseEntry` DTO, stripping binary/URL fields from receipts and keeping only `{ filename, content_type, size }`.
- **`aggregateDistinctValues(collection, field, filter, { unwind? })`** — runs a `$match` (+ optional `$unwind`) + `$group` `$addToSet` pipeline returning distinct values (or `[]` when empty).
- **`requireExpenseSpacesAdmin()`** — verifies the `lifeos_token` HTTP-only cookie via `verifyToken`.
- **`logExpenseSpacesRouteError(route, operation, error)`** — logs only `[Expense Spaces] <route> <operation> failed` and `error_type` (never raw error messages or payloads).

## Document Filenames (`document-filename.ts`)

- **`splitDocumentFilename(filename)`** — splits on the last dot when it is neither leading (`.env`) nor trailing (`file.`), returning `{ basename, extension }`.
- **`validateDocumentFilename(filename)`** — trims and rejects empty strings, lengths over 255 characters, `"."` / `".."`, path separators (`/` or `\`), and ASCII control characters (`\u0000`–`\u001F`, `\u007F`). Returns an error message string or `null`.

## Public Share Helpers (`share-token.ts`, `public-share.ts`)

- **`createShareToken(nonce, secret)`** — HMAC-SHA256 of `expense-space-share:${nonce}` encoded as base64url (43 chars).
- **`createShortShareToken(nonce, secret)`** — first 6 characters of `createShareToken`.
- **`hashShareToken(token)`** — SHA-256 hex digest stored in `expense_space_shares.tokenHash`.
- **`isShareToken(token)`** — matches `/^(?:[A-Za-z0-9_-]{6}|[A-Za-z0-9_-]{43})$/`.
- **`newShareNonce()`** — 32 random bytes encoded as hex.
- **`shareHeaders`** — `Cache-Control: private, no-store`, `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow`, `X-Content-Type-Options: nosniff`.
- **`unavailable()`** — returns HTTP `404` `{ error: "This share is unavailable" }` with `shareHeaders`.
- **`resolveShare(token)`** — validates token format before opening MongoDB, looks up an unpaused (`paused: false`) share by `tokenHash`, verifies the backing `content` document exists with `module_type: "expense_space"`, and returns `{ db, space }` or `null`.

## Key Consumers

| Consumer                                                                                                                                                             | Uses                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| [`src/app/api/expense-spaces/route.ts`](../../app/api/expense-spaces/route.ts)                                                                                       | `server.ts`, `validation.ts`                                  |
| [`src/app/api/expense-spaces/[spaceId]/route.ts`](../../app/api/expense-spaces/%5BspaceId%5D/route.ts)                                                               | `server.ts`, `validation.ts`                                  |
| [`src/app/api/expense-spaces/[spaceId]/entries/route.ts`](../../app/api/expense-spaces/%5BspaceId%5D/entries/route.ts)                                               | `server.ts`, `validation.ts`                                  |
| [`src/app/api/expense-spaces/[spaceId]/entries/[entryId]/route.ts`](../../app/api/expense-spaces/%5BspaceId%5D/entries/%5BentryId%5D/route.ts)                       | `server.ts`, `validation.ts`                                  |
| [`src/app/api/expense-spaces/[spaceId]/docs/route.ts`](../../app/api/expense-spaces/%5BspaceId%5D/docs/route.ts)                                                     | `server.ts`, `document-filename.ts`                           |
| [`src/app/api/expense-spaces/[spaceId]/docs/[documentId]/route.ts`](../../app/api/expense-spaces/%5BspaceId%5D/docs/%5BdocumentId%5D/route.ts)                       | `server.ts`, `document-filename.ts`                           |
| [`src/app/api/expense-spaces/[spaceId]/report/route.ts`](../../app/api/expense-spaces/%5BspaceId%5D/report/route.ts)                                                 | `report.ts`, `report-pdf.ts`, `server.ts`                     |
| [`src/app/api/expense-spaces/analytics/route.ts`](../../app/api/expense-spaces/analytics/route.ts)                                                                   | `analytics.ts`, `server.ts`, `validation.ts`                  |
| [`src/app/api/expense-spaces/shares/route.ts`](../../app/api/expense-spaces/shares/route.ts)                                                                         | `share-token.ts`, `server.ts`                                 |
| [`src/app/api/shared/expense-space/[token]/route.ts`](../../app/api/shared/expense-space/%5Btoken%5D/route.ts)                                                       | `public-share.ts`                                             |
| [`src/app/api/shared/expense-space/[token]/attachment/[kind]/[id]/route.ts`](../../app/api/shared/expense-space/%5Btoken%5D/attachment/%5Bkind%5D/%5Bid%5D/route.ts) | `public-share.ts`, `server.ts`                                |
| [`src/app/shared/expense-space/[token]/page.tsx`](../../app/shared/expense-space/%5Btoken%5D/page.tsx)                                                               | `public-share.ts`                                             |
| [`src/lib/cli/adapters/expense-spaces.ts`](../cli/adapters/expense-spaces.ts)                                                                                        | `analytics.ts`, `report.ts`, `report-pdf.ts`, `validation.ts` |
| [`src/modules/expense-spaces/bulk-edit.ts`](../../modules/expense-spaces/bulk-edit.ts)                                                                               | `isCalendarDate`                                              |
| [`src/modules/expense-spaces/components/BulkCategoryPicker.tsx`](../../modules/expense-spaces/components/BulkCategoryPicker.tsx)                                     | `normalizeName`                                               |
| [`src/modules/expense-spaces/components/ExpenseSpaceDocuments.tsx`](../../modules/expense-spaces/components/ExpenseSpaceDocuments.tsx)                               | `splitDocumentFilename`, `validateDocumentFilename`           |
| [`src/lib/insurance/documents.ts`](../insurance/documents.ts)                                                                                                        | `validateDocumentFilename`                                    |
| [`src/app/api/warranty/[id]/documents/[documentId]/route.ts`](../../app/api/warranty/%5Bid%5D/documents/%5BdocumentId%5D/route.ts)                                   | `splitDocumentFilename`, `validateDocumentFilename`           |
| [`src/modules/warranty/Documents.tsx`](../../modules/warranty/Documents.tsx)                                                                                         | `splitDocumentFilename`, `validateDocumentFilename`           |

## Usage Examples

### Parse entry query filters

```ts
import {
  ExpenseSpaceQueryError,
  parseExpenseEntryFilters,
} from "@/lib/expense-spaces/validation";

try {
  const filters = parseExpenseEntryFilters(new URL(req.url).searchParams);
  // filters.page, filters.pageSize, filters.sort, optional search/date/taxonomy bounds
} catch (error) {
  if (error instanceof ExpenseSpaceQueryError) {
    return Response.json({ error: error.message }, { status: 400 });
  }
  throw error;
}
```

### Resolve an active public share

```ts
import {
  resolveShare,
  shareHeaders,
  unavailable,
} from "@/lib/expense-spaces/public-share";

const resolved = await resolveShare(token);
if (!resolved) return unavailable();
return Response.json({ name: resolved.space.name }, { headers: shareHeaders });
```

### Build and render a space PDF report

```ts
import {
  buildExpenseSpaceReport,
  createExpenseSpaceReportFilename,
} from "@/lib/expense-spaces/report";
import { renderExpenseSpaceReportPdf } from "@/lib/expense-spaces/report-pdf";

const generatedAt = new Date();
const report = buildExpenseSpaceReport({ space, entries, generatedAt });
const pdfBytes = renderExpenseSpaceReportPdf(report);
const filename = createExpenseSpaceReportFilename(
  report.spaceName,
  generatedAt,
);
```

## Tests

Unit tests live under `src/lib/expense-spaces/__tests__/`:

- `analytics.test.ts` — currency/scope/date filtering, normalization, and top-10 rankings.
- `document-filename.test.ts` — extension splitting and unsafe filename rejection.
- `public-share.test.ts` — token format gating, digest lookup, missing parent handling, and `unavailable()` headers.
- `report.test.ts` — newest-first full ledger, historic taxonomy fallbacks, Indian money formatting, and safe filename generation.
- `report-pdf.test.ts` — PDF header generation, ledger-before-category-analysis ordering, and empty ledger handling.
- `server.test.ts` — receipt normalization, DTO projection, aggregation pipeline, admin auth, and redacted error logging.
- `share-token.test.ts` — secret-dependent HMAC token derivation, hashing, and 6-char/legacy link format checks.
- `validation.test.ts` — taxonomy invariants, currency locks, calendar date validation, regex escaping, and filter parsing.

```bash
NODE_ENV=test pnpm vitest run src/lib/expense-spaces
```
