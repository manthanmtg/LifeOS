# Expense Spaces

Expense Spaces is a private LifeOS module for independent project and
life-event ledgers. A renovation, pet, trip, or estate can keep its own
currency, budget, category tree, entries, documents, reports, and analytics
without changing the existing day-to-day Expenses module.

## Registration and storage

- Admin route: `/admin/expense-spaces`
- Registry slug: `expense-spaces` (`src/registry.ts`)
- Parent discriminator: `expense_space` (`ExpenseSpaceSchema`)
- Entry discriminator: `expense_space_entry` (`ExpenseSpaceEntrySchema`)
- Document discriminator: `expense_space_document` (`ExpenseSpaceDocumentSchema`)
- Visibility: always private (`is_public: false`)
- Storage: the shared MongoDB `content` collection (Discriminator Pattern)

Each parent receives an immutable UUID `payload.space_key`. Entries and
documents refer to that key rather than the parent's MongoDB `_id`, so an
export/import may replace MongoDB IDs without breaking the relationship.
Category and subcategory IDs are UUIDs for the same reason.

The `content` collection includes these child indexes (configured in `src/lib/seed.ts`):

```js
{ module_type: 1, "payload.space_key": 1, "payload.date": -1 }
{ module_type: 1, "payload.space_key": 1, created_at: -1 }
```

## Data schemas & contracts

All three discriminators are registered in `SchemaRegistry` (`src/lib/schemas.ts`).

### Parent contract (`expense_space`)

Key fields in `ExpenseSpaceSchema`:

| Field           | Type / Constraint                                          | Notes                                                                  |
| --------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------- |
| `space_key`     | `string` (UUID)                                            | Server-assigned immutable parent key                                   |
| `name`          | `string` (1–100 chars)                                     | Trimmed; unique after normalization                                    |
| `description`   | `string` (1–500 chars, optional)                           | Optional space description                                             |
| `currency`      | `CurrencyCodeSchema` (default `"USD"`)                     | Immutable after the first entry                                        |
| `number_format` | `"western"` \| `"indian"` (default `"western"`)            | Controls money formatting                                              |
| `budget`        | `{ amount > 0, cadence: "total" \| "monthly" }` (optional) | Budget threshold                                                       |
| `status`        | `"active"` \| `"archived"` (default `"active"`)            | Archived spaces are read-only                                          |
| `categories`    | `ExpenseSpaceCategory[]` (1–100 items)                     | Each has UUID `id`, `name`, `is_active`, and `subcategories` (max 100) |

New spaces start with an active `Other` category. Currency becomes immutable
after the first entry because changing it would relabel historical amounts
without an exchange rate. Space updates use `updated_at` as an optimistic
concurrency token (`expected_updated_at`); stale writes return `409`.

Used taxonomy values may be renamed or archived, but not removed. Unused values
may be removed. Historical entries and analytics continue to resolve archived
values by ID.

### Entry contract (`expense_space_entry`)

Key fields in `ExpenseSpaceEntrySchema`:

| Field            | Type / Constraint                                                                                                   | Notes                                                                 |
| ---------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `space_key`      | `string` (UUID)                                                                                                     | Derived by server from parent space                                   |
| `currency`       | `CurrencyCodeSchema`                                                                                                | Immutable snapshot from parent space                                  |
| `amount`         | `number` (`> 0`)                                                                                                    | Required positive expense amount                                      |
| `date`           | `CalendarDateSchema` (`YYYY-MM-DD`)                                                                                 | Strict calendar date                                                  |
| `description`    | `string` (2–200 chars)                                                                                              | Required summary                                                      |
| `paid_to`        | `string` (1–120 chars)                                                                                              | Required payee                                                        |
| `category_id`    | `string` (UUID)                                                                                                     | Must reference an active category on write                            |
| `subcategory_id` | `string` (UUID, optional)                                                                                           | Must belong to the selected category                                  |
| `payment_method` | `"Cash"` \| `"Debit Card"` \| `"Credit Card"` \| `"Bank Transfer"` \| `"UPI"` \| `"Cheque"` \| `"Other"` (optional) | Optional payment method                                               |
| `reference`      | `string` (1–120 chars, optional)                                                                                    | Optional invoice/reference number                                     |
| `notes`          | `string` (1–2000 chars, optional)                                                                                   | Optional notes                                                        |
| `tags`           | `string[]` (max 20, 1–50 chars each)                                                                                | Deduplicated case-insensitively                                       |
| `receipt_url`    | `string` (URL, max 2048 chars, optional)                                                                            | Optional external receipt link                                        |
| `receipts`       | `ExpenseReceiptAttachment[]` (max 10, optional)                                                                     | Up to 5 MB/file, 10 MB combined (`receipt` retained for legacy reads) |

The server derives `space_key` and the immutable currency snapshot from the
parent. It verifies parent ownership on every entry read, update, and delete.
Archived spaces remain readable but reject entry mutations until restored.

### Document contract (`expense_space_document`)

Key fields in `ExpenseSpaceDocumentSchema`:

| Field          | Type / Constraint                      | Notes                                    |
| -------------- | -------------------------------------- | ---------------------------------------- |
| `space_key`    | `string` (UUID)                        | Derived by server from parent space      |
| `filename`     | `string` (1–255 chars)                 | Display filename                         |
| `content_type` | `MimeTypeSchema`                       | Defaults to `"application/octet-stream"` |
| `data`         | `string` (base64, max 7,000,000 chars) | Stripped from list/rename responses      |
| `size`         | `number` (int, `0`–`5 * 1024 * 1024`)  | Decoded byte size (5 MB cap)             |

- Renaming (`PATCH`) validates against `ExpenseSpaceDocumentRenameSchema` (no
  path separators or control characters) and preserves the existing file
  extension.
- Archived spaces reject document uploads, renames, and deletions with `409`
  until restored.
- Deleting a space (`DELETE /api/expense-spaces/[spaceId]`) cascades to its
  entries, documents, and share record in `expense_space_shares`.

## API routes

All admin routes require an authenticated administrator. Middleware protects the
entire `/api/expense-spaces` family and route handlers repeat the authorization
check for defense in depth.

| Route                                             | Methods                          | Purpose                                                           |
| ------------------------------------------------- | -------------------------------- | ----------------------------------------------------------------- |
| `/api/expense-spaces`                             | `GET`, `POST`                    | Filtered compact list and space creation                          |
| `/api/expense-spaces/[spaceId]`                   | `GET`, `PUT`, `DELETE`           | Detail, concurrency-safe settings, confirmed cascade deletion     |
| `/api/expense-spaces/[spaceId]/entries`           | `GET`, `POST`                    | Filtered/paginated ledger and entry creation                      |
| `/api/expense-spaces/[spaceId]/entries/[entryId]` | `PUT`, `DELETE`                  | Ownership-scoped entry mutation                                   |
| `/api/expense-spaces/[spaceId]/docs`              | `GET`, `POST`                    | Paginated document metadata list (default 25, max 100) and upload |
| `/api/expense-spaces/[spaceId]/docs/[documentId]` | `GET`, `PATCH`, `DELETE`         | Document download, extension-safe rename, and deletion            |
| `/api/expense-spaces/[spaceId]/report`            | `GET`                            | Generates a downloadable PDF ledger & spending breakdown report   |
| `/api/expense-spaces/analytics`                   | `GET`                            | Narrow, server-side analytics projection                          |
| `/api/expense-spaces/shares`                      | `GET`, `POST`, `PATCH`, `DELETE` | Admin management of per-space public share links                  |

Generic `/api/content` creation and mutation rejects all three discriminators
(`expense_space`, `expense_space_entry`, `expense_space_document`). This prevents
callers from bypassing ownership, taxonomy, archive, currency, concurrency, and
cascade rules.

Ledger query parameters include search, inclusive date bounds, category,
subcategory, paid to, payment method, sort, page, and page size. The default is
50 rows and the server caps pages at 100 rows.

### Example usage

Create a space and download its PDF report from a local development server.
The login stores an admin session in a temporary cookie jar; mutation requests
also send the same-host `Origin` required by the CSRF check.

```bash
read -rs -p "Admin password: " LIFEOS_PASSWORD; echo
export LIFEOS_PASSWORD
cookie_jar=$(mktemp)
trap 'rm -f "$cookie_jar"; unset LIFEOS_PASSWORD' EXIT

python3 -c 'import json, os; print(json.dumps({"password": os.environ["LIFEOS_PASSWORD"]}))' |
  curl --fail-with-body -sS -c "$cookie_jar" \
    -H 'Content-Type: application/json' -H 'Origin: http://localhost:3091' \
    --data-binary @- http://localhost:3091/api/auth/login

space_id=$(curl --fail-with-body -sS -b "$cookie_jar" \
  -H 'Content-Type: application/json' -H 'Origin: http://localhost:3091' \
  -d '{"name":"Kitchen Renovation","currency":"USD","number_format":"western"}' \
  http://localhost:3091/api/expense-spaces |
  python3 -c 'import json, sys; print(json.load(sys.stdin)["data"]["_id"])')

curl --fail-with-body -sS -b "$cookie_jar" -o report.pdf \
  "http://localhost:3091/api/expense-spaces/$space_id/report"
rm -f "$cookie_jar"
unset LIFEOS_PASSWORD
trap - EXIT
```

## UI behavior

The overview supports active, archived, and all-space filters. Selecting a
space opens URL-backed `expenses`, `docs`, `analytics`, and `settings` tabs.
Below 48rem, the workspace starts on `overview` and uses bottom tabs.
Shared links support `#overview`, `#ledger`, `#analytics` and `#documents` on
phones. Larger screens keep the combined shared view.

- **Expenses**: Responsive ledger with visible, searchable notes, multi-receipt upload and inline preview, and inline category
  creation during entry capture (the parent taxonomy save completes before the
  entry is submitted, and a failed entry save retains the draft).
- **Docs**: Searchable, paginated document vault with upload, inline preview,
  extension-preserving rename, download, and delete.
- **Analytics**: Interactive breakdowns and charts plus the **Create expense
  report** dialog (`ExpenseSpaceReportDialog`) for generating, previewing,
  downloading, and sharing PDF reports via the Web Share API.
- **Settings**: Currency/number-format/budget/taxonomy management, archive &
  restore controls, and exact-name confirmed hard deletion.

Archived spaces show their historical ledger, documents, and analytics in
read-only mode. Initial module, ledger, analytics, chart, tab, and widget loads
use rich skeletons.

## Bulk editing expenses

In an active space, **Bulk edit** loads the entire ledger independently of the
current filters and page. Users can edit rows, expand additional fields and
receipts, review edited rows, and undo individual drafts. Saving includes edited
rows hidden by search. Referenced new categories are saved before entry updates.

Each entry is saved separately with its original `updated_at` as a concurrency
token. Successful rows remain saved if other rows fail; failed drafts remain open
for review. If a row changed in another session, copy any needed edits before
reopening Bulk edit to load the latest version. Archived spaces cannot be edited.

## Analytics rules

Analytics are computed on the server from narrow parent and entry projections.
They include totals, transaction count, average, largest expenses, and
breakdowns by space, category, category/subcategory path, paid to, payment
method, and month.

Per-space analytics use the space's locked currency. All-spaces analytics
requires an explicit currency scope, includes active and archived history, and
displays that LifeOS performs no currency conversion. Equal category names and
paid-to values merge only after case folding and whitespace normalization;
subcategory values use their full category path. Missing taxonomy metadata is
reported under `Unknown category` or `Unknown subcategory`.

Charts have visible legends and nearby accessible data tables. Date preset,
custom range, currency, and all-spaces number-format choices are stored in the
URL.

## Dashboard widget

The widget (`Widget.tsx`) reads only
`/api/widgets/summary?module_type=expense_space`. It shows active spaces,
current-month entries in active spaces, configured budgets, and currencies in
use. The whole card links to `/admin/expense-spaces`, contains no nested
controls, and uses the repository's responsive widget primitives.

## Public sharing

Sharing is opt-in per space. The admin-only `/api/expense-spaces/shares`
endpoint manages one link per space; the Expense Spaces home page and each
space provide controls (`ExpenseSpaceShareManager`). A random nonce and token
hash are stored in the `expense_space_shares` collection. The bearer token is
derived from the nonce and `JWT_SECRET` so the owner can copy it again without
storing the token. New links use six-character codes, which offer substantially
less protection from guessing; a unique index prevents collisions. Existing
longer links still work. Changing `JWT_SECRET` prevents reconstruction of
existing links: delete and recreate them to copy new links. Existing holders
retain access until the link is paused or deleted.

Public read-only routes:

- Page: `/shared/expense-space/[token]` (`SharedExpenseSpace.tsx`)
- Summary & paginated ledger/documents: `GET /api/shared/expense-space/[token]`
  includes the current budget, expense notes, documents and spending breakdown.
  The ledger supports `search`, `category`, `notes=1`, `date_from`, `date_to`,
  `payment_method` and `sort`. Filters leave whole-space totals unchanged.
- Attachment/document download:
  `GET /api/shared/expense-space/[token]/attachment/[kind]/[id]` (`kind` is
  `document` or `receipt`, with optional `index` for multi-receipt entries)

Each read checks the active share and parent, and each attachment is scoped to
the parent. Unsafe document types download rather than execute in the browser.
Links are bearer credentials and may be forwarded. They are not included in the
content export; importing content under different IDs does not transfer share
settings.

## CLI integration

When the LifeOS CLI is enabled, `expense-spaces` and `expense-spaces.entries`
are exposed via `src/lib/cli/adapters/expense-spaces.ts` (including `analytics`
and `report-download` actions), enforcing the same validation, ownership,
currency, and archive rules as the web routes.

## Verification

Focused tests live beside schemas, domain helpers, API routes, and UI
components. Run the full repository gate before merging:

```bash
pnpm format
pnpm check
```
