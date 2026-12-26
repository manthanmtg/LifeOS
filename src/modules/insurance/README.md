# Insurance

Insurance is a private, admin-only module for tracking policies, documents, recurring premiums, year-based life terms, nominees, and claims. It uses the `insurance_policy` discriminator in the shared `content` collection under registry slug `insurance` (`adminOnly: true`, `defaultPublic: false`, icon `Umbrella`, grouped under **Money** in [`AdminSidebar.tsx`](../../components/shell/AdminSidebar.tsx)), with private file bytes stored separately under the `insurance_file` discriminator. There is no public view. See [info.md](info.md) for the in-app user guide.

## Data schema

[`PolicySchema`](../../lib/insurance/model.ts) is registered as `insurance_policy` in [`SchemaRegistry`](../../lib/schemas.ts). [`InsuranceFileSchema`](../../lib/insurance/documents.ts) is a strict Zod object registered as `insurance_file` (`{ key: uuid, data: base64 }`) and mapped to `insurance` in [`src/lib/metrics/server.ts`](../../lib/metrics/server.ts).

| Field                | Type / Constraints                                                                                               | Default    |
| -------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------- |
| `name`, `insurer`    | Required trimmed string, 1–150 characters                                                                        | —          |
| `category`           | Enum: `Life`, `Health`, `Motor`, `Home`, `Travel`, `Accident`, `Business`, `Other`                               | —          |
| `number`             | Trimmed string, max 250 characters                                                                               | `""`       |
| `holder`, `insured`  | Trimmed string, max 250 characters                                                                               | `""`       |
| `contact`            | Trimmed string, max 250 characters                                                                               | `""`       |
| `notes`              | Trimmed string, max 3,000 characters                                                                             | `""`       |
| `document`           | Legacy HTTPS URL (max 2,048 chars) or `""`; surfaced as document ID `"legacy"` by `documentsOf()`                | `""`       |
| `documentCategories` | Custom category names (up to 80, each 1–60 chars, no control chars); managed by the policy documents API         | `[]`       |
| `documents`          | Up to 500 discriminated entries (`kind: "link"` or `kind: "file"`); managed by the policy documents API          | `[]`       |
| `currency`           | Enum: `INR`, `USD`, `EUR`, `GBP`, `AED`, `AUD`, `CAD`, `SGD`, `JPY`, `CHF`, `NZD`, `SAR`                         | `"INR"`    |
| `cover`, `premium`   | Non-negative number, max `1e13`, multiple of `0.01`                                                              | `0`        |
| `frequency`          | Enum: `Monthly`, `Quarterly`, `Half-yearly`, `Yearly`, `One-time`                                                | `"Yearly"` |
| `termType`           | Enum: `Manual`, `Maturity`, `Income` (year-based terms require `category: "Life"`)                               | `"Manual"` |
| `payingYears`        | Integer `0`–`100` (`0` for `One-time` single payment; `1–120` total `payingYears + waitingYears`)                | `0`        |
| `waitingYears`       | Integer `0`–`120`                                                                                                | `0`        |
| `priorPayments`      | Integer `0`–`1200` (cannot exceed scheduled instalments)                                                         | `0`        |
| `payoutEvery`        | Integer `0`–`120` (money-back interval in years; must fall before maturity)                                      | `0`        |
| `payoutAmount`       | Non-negative number, max `1e13`, multiple of `0.01`                                                              | `0`        |
| `benefit`            | Expected maturity benefit (non-negative number, multiple of `0.01`; unused for `Income` plans)                   | `0`        |
| `start`, `expiry`    | ISO calendar date (`z.iso.date()`) or `""`                                                                       | `""`       |
| `firstDue`           | ISO calendar date or `""`; derived from term fields when `termType` is `Maturity` or `Income`                    | `""`       |
| `payUntil`           | ISO calendar date or `""`; derived as last premium date for year-based terms                                     | `""`       |
| `maturity`           | ISO calendar date or `""`; derived as target date for `Maturity` terms and cleared for `Income` terms            | `""`       |
| `archived`           | Boolean; pauses reminders and removes the policy from active coverage totals                                     | `false`    |
| `notify`             | Boolean; opts the policy into notification alerts                                                                | `false`    |
| `nominees`           | Up to 30 entries (`{ name, relation, share }`); non-empty shares must sum to exactly `100%`                      | `[]`       |
| `payments`           | Up to 1,200 entries (`{ due, paid, amount, reference }`); unique `due` dates; `paid` cannot be in future         | `[]`       |
| `claims`             | Up to 500 entries (`{ title, reference, date, amount, status, received, followUp, notes }`); `received ≤ amount` | `[]`       |

When `termType` is `"Maturity"` or `"Income"`, `PolicySchema.overwrite()` computes `firstDue`, `payUntil`, and `maturity` from `start`, `frequency`, `payingYears`, `waitingYears`, and `priorPayments` via [`termDates()`](../../lib/insurance/terms.ts). Permanent document categories in [`documents.ts`](../../lib/insurance/documents.ts) are `Policy documents`, `Renewal receipts`, and `Other`.

### Live write rules

In addition to Zod validation, [`policyWriteIssue()`](../../lib/insurance/write-validation.ts) enforces two checks on live `POST` / `PUT` writes using the civil day resolved from the `X-LifeOS-Timezone` header (falling back to `UTC`):

- `currency` cannot be changed while `payments` or `claims` exist on the stored policy.
- `payments[].paid` and `claims[].date` cannot be after today's civil day.

## Module & library files

| File                                                                           | Role                                                                                                   |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| [`AdminView.tsx`](AdminView.tsx)                                               | Data loading, URL query deep-linking (`?id=&document=`), `<dialog>` shell, versioned saves             |
| [`Portfolio.tsx`](Portfolio.tsx)                                               | Main view with `Policies`, `Schedule`, `Claims`, and `Nominees` tabs and currency totals               |
| [`Details.tsx`](Details.tsx)                                                   | Policy detail drawer showing status, coverage, schedule, life timeline, nominees, and claims           |
| [`Editor.tsx`](Editor.tsx)                                                     | Forms for creating/editing policies, payments, claims, nominees, and notification channels             |
| [`Documents.tsx`](Documents.tsx)                                               | Document library UI with category management, multi-file upload, link editor, and preview              |
| [`LifeTerms.tsx`](LifeTerms.tsx)                                               | Year-based life term builder, LIC timing presets, and phase timeline bar                               |
| [`Nominees.tsx`](Nominees.tsx)                                                 | Cross-policy nominee directory and batch name matching/renaming                                        |
| [`Coast.tsx`](Coast.tsx)                                                       | Theme-aware inline SVG night-watch banner used in the portfolio header                                 |
| [`shared.tsx`](shared.tsx)                                                     | Category icons (`kinds`), `PolicySelect`, `money()`, `dateLabel()`, `relative()`, `Panel`              |
| [`Widget.tsx`](Widget.tsx)                                                     | Bento Grid widget showing active policy count and next upcoming/overdue milestone                      |
| [`info.md`](info.md)                                                           | In-app user guidance served via `/api/module-info/insurance`                                           |
| [`lib/insurance/model.ts`](../../lib/insurance/model.ts)                       | `PolicySchema`, `ScheduleSchema`, `state()`, `nextDue()`, `timeline()`, `milestones()`, `annualCost()` |
| [`lib/insurance/terms.ts`](../../lib/insurance/terms.ts)                       | `intervals`, `anniversary()`, `termDates()`, `nextPayout()`, and `licExamples`                         |
| [`lib/insurance/documents.ts`](../../lib/insurance/documents.ts)               | `InsuranceFileSchema`, document/category schemas, `maxFileMiB` (`10`), `uploadPartBytes` (`384 KiB`)   |
| [`lib/insurance/document-store.ts`](../../lib/insurance/document-store.ts)     | `downloadDocument()`, `writeDocument()`, `removePolicyFiles()`, and CLI `documentHandlers()`           |
| [`lib/insurance/write-validation.ts`](../../lib/insurance/write-validation.ts) | `insuranceRequestDay()` and `policyWriteIssue()` for live write validation                             |
| [`lib/insurance/backup.ts`](../../lib/insurance/backup.ts)                     | `validateInsuranceBackup()` ensuring every `insurance_file` UUID matches one policy entry              |

## Key features

- **Portfolio views**: Switches between `Policies`, `Schedule` (upcoming milestones and payment history), `Claims` (defaults to open claims, excluding `Settled`, `Rejected`, and `Withdrawn`), and `Nominees` (aggregated directory with cross-policy name matching).
- **Currency-grouped totals**: Sums active coverage and annualized recurring premiums per currency without converting across currencies.
- **Year-based life terms**: Supports `Maturity` and `Income` schedules, money-back intervals, prior instalment offsets, and timing presets in `licExamples` (Jeevan Labh, New Money Back 20, Jeevan Utsav).
- **Chunked private documents**: Uploads files up to `10 MiB` (`application/pdf`, `image/jpeg`, `image/png`, `image/gif`, `image/webp`, or `application/octet-stream`) in sequential `384 KiB` decoded parts (`512 KiB` base64), returning HTTP `202` until the final part commits.
- **Reminders**: Registered in [`src/lib/notifications/catalog.ts`](../../lib/notifications/catalog.ts) (`defaultEnabled: true`, lead days `[7, 1, 0]`) for events `premium`, `expiry`, `maturity`, `claim_follow_up`, `waiting`, `income`, and `money_back`.

## Privacy, API & concurrency contract

```mermaid
flowchart LR
  UI["Insurance AdminView / CLI"] --> Content["/api/content (insurance_policy)"]
  UI --> Docs["/api/insurance/[id]/documents"]
  Content --> PolicyDoc["content: insurance_policy"]
  Docs --> PolicyDoc
  Docs --> FileDoc["content: insurance_file"]
```

- **Always private**: Unauthenticated `GET` requests to `/api/content?module_type=insurance_policy` or `/api/content/[id]` return `401`, and `insurance_policy` / `insurance_file` are excluded from public queries. `POST` and `PUT` reject `is_public: true` with `400`, and `PUT` forces `is_public: false`.
- **Isolated file records**: `insurance_file` documents cannot be queried or written directly via `/api/content` (`404` on `GET /api/content?module_type=insurance_file`, `404` on `/api/content/[id]`, `400` on `POST`). `POST /api/content` also rejects non-empty `documents` or `documentCategories`, and `PUT /api/content/[id]` preserves stored `documents` and `documentCategories` so metadata stays owned by the document actions.
- **Optimistic concurrency**: `POST`, `GET /api/content/[id]`, and `PUT` return a `version` token. `PUT` and `DELETE` require a matching `If-Match: <version>` header (`409` otherwise). `PATCH /api/content/[id]` returns `405` (`Use a versioned PUT to update insurance policies.`). Deleting a policy also deletes its `insurance_file` blobs via `removePolicyFiles()`.
- **Dedicated documents endpoint**: [`/api/insurance/[id]/documents`](../../app/api/insurance/[id]/documents/route.ts) requires an admin session (`sub === "admin"`). `GET` streams a file attachment with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`; `POST` accepts a bounded 15 MiB JSON body `{ action, input }` with `If-Match` and supports `create-category`, `rename-category`, `delete-category`, `upload-document`, `add-link`, `update-document`, and `delete-document`.
- **Widget summary**: [`Widget.tsx`](Widget.tsx) fetches `GET /api/widgets/summary?module_type=insurance_policy` (projected with `scheduleProjection` and parsed by `ScheduleSchema`) returning `{ active, next, overdue }`, rendered via `WidgetStat` + `WidgetHighlight` inside `WidgetCard` linking to `/admin/insurance`.
- **CLI access**: Registered as the `insurance` resource in [`src/lib/cli/catalog.ts`](../../lib/cli/catalog.ts) with filters and custom actions defined in [`src/lib/cli/insurance-actions.ts`](../../lib/cli/insurance-actions.ts) (`summary`, `schedule`, `payments`, `claims`, `nominees`, `timeline`, `destinations`, payment/claim mutations, `set-nominees`, `archive`, `restore`, and document read/write actions).

## Examples

List policies (admin session required):

```sh
curl -b "lifeos_token=$LIFEOS_TOKEN" \
  'http://localhost:3091/api/content?module_type=insurance_policy'
```

Create a life policy with a year-based maturity term:

```sh
curl -X POST http://localhost:3091/api/content \
  -b "lifeos_token=$LIFEOS_TOKEN" \
  -H 'Content-Type: application/json' \
  -H 'X-LifeOS-Timezone: Asia/Kolkata' \
  -d '{
    "module_type": "insurance_policy",
    "is_public": false,
    "payload": {
      "name": "Jeevan Labh",
      "insurer": "LIC",
      "category": "Life",
      "start": "2026-01-01",
      "premium": 25000,
      "frequency": "Yearly",
      "termType": "Maturity",
      "payingYears": 10,
      "waitingYears": 6
    }
  }'
```

Add an HTTPS document link using the policy's current `version`:

```sh
curl -X POST "http://localhost:3091/api/insurance/$POLICY_ID/documents" \
  -b "lifeos_token=$LIFEOS_TOKEN" \
  -H 'Content-Type: application/json' \
  -H "If-Match: $POLICY_VERSION" \
  -d '{
    "action": "add-link",
    "input": {
      "name": "Insurer portal",
      "category": "Policy documents",
      "url": "https://example.org/policy"
    }
  }'
```

Inspect policies or upcoming milestones via the `lifeos` CLI:

```sh
lifeos list insurance --status Active --format json
lifeos run insurance schedule --kind Premium
lifeos run insurance summary --currency INR
```
