# Insurance Helpers (`src/lib/insurance`)

Shared schemas, term math, live-write checks, backup integrity validation, and server-side document storage backing the Insurance module, `/api/insurance/[id]/documents`, `/api/content`, `/api/widgets/summary`, notification agenda, dashboard briefing, backups, and CLI adapters.

See [Insurance Module README](../../modules/insurance/README.md) for module registration, UI components, and the full field-by-field `PolicySchema` table.

## Overview

| File                  | Runtime     | Role                                                                                                 |
| --------------------- | ----------- | ---------------------------------------------------------------------------------------------------- |
| `model.ts`            | Isomorphic  | `PolicySchema`, `ScheduleSchema`, status/cost helpers, `nextDue`, `timeline`, and `milestones`.      |
| `terms.ts`            | Isomorphic  | `intervals`, `termFields`, `hasTerm`, `anniversary`, `termDates`, `nextPayout`, and `licExamples`.   |
| `documents.ts`        | Isomorphic  | Document categories, `InsuranceFileSchema`, upload chunk constants, read/write action Zod schemas.   |
| `write-validation.ts` | Isomorphic  | Request civil-day resolution (`insuranceRequestDay`) and live-write invariants (`policyWriteIssue`). |
| `file-data.ts`        | Server-only | Strict base64 decoder (`decodeInsuranceFile`) enforcing the 10 MiB decoded byte limit.               |
| `backup.ts`           | Server-only | Cross-record backup validator (`validateInsuranceBackup`) matching `insurance_file` blobs to docs.   |
| `upload-parts.ts`     | Server-only | Atomic 384 KiB chunked upload staging (`acceptUploadPart`) in the `insurance_uploads` collection.    |
| `document-store.ts`   | Server-only | Optimistic-concurrency document mutations, magic-byte MIME detection, download, and CLI handlers.    |

`file-data.ts`, `upload-parts.ts`, and `document-store.ts` declare `import "server-only"`. `backup.ts` imports `decodeInsuranceFile` from `file-data.ts`, so it is also server-only.

## Architecture & Data Flow

```mermaid
flowchart LR
  UI["Insurance UI (src/modules/insurance)"] -->|model / terms / documents| API["/api/content & /api/insurance/[id]/documents"]
  CLI["CLI adapter (src/lib/cli/adapters/insurance.ts)"] -->|documentHandlers| Store["document-store.ts"]
  API -->|POST / GET| Store
  Store -->|chunked upload| Uploads[("MongoDB: insurance_uploads (15m TTL)")]
  Store -->|CAS policy write + blob| Content[("MongoDB: content")]
  Backup["src/lib/backups/prepare.ts"] -->|validateInsuranceBackup| Content
  Briefing["Briefing / Agenda / Widget summary"] -->|scheduleProjection / milestones / state| Content
```

## Policy Model & Scheduling (`model.ts`)

- **Enums**: `categories` (`Life`, `Health`, `Motor`, `Home`, `Travel`, `Accident`, `Business`, `Other`), `stages` (`Submitted` → `Withdrawn`), `currencies` (`INR`, `USD`, `EUR`, `GBP`, `AED`, `AUD`, `CAD`, `SGD`, `JPY`, `CHF`, `NZD`, `SAR`), and `intervals` (re-exported from `terms.ts`).
- **`PolicySchema`**: Runs `.overwrite()` to derive `firstDue`, `payUntil`, and `maturity` (cleared for `Income` plans) whenever `hasTerm(p)` is true, then runs `.superRefine()` to enforce:
  - `libraryIssue(p)` for unique category names, doc count cap (`500`), valid categories, and unique doc IDs.
  - Year-based terms limited to `category: "Life"` with `start` and `premium` set, valid `payingYears`/`waitingYears` (`1–120` total years), `priorPayments <= totalPayments`, `expiry >= target`, money-back interval before maturity, no `benefit` on `Income` plans, and logged payment `due` dates matching scheduled anniversaries after `priorPayments`.
  - Non-empty `nominees` shares summing to exactly `100%` (checked in hundredths: `10000`).
  - Unique `payments[].due`, non-reversed `start`/`expiry`/`maturity`/`payUntil`/`firstDue`, `claims[].received <= amount`, and `claims[].followUp >= date`.
- **Lean queries**: `scheduleFields`, `scheduleProjection`, and `ScheduleSchema` select only date and lifecycle fields for dashboard widgets, briefing, and notification agenda scans.
- **Pure helpers**:
  - `openClaim(c)` — `true` when status is not `Settled`, `Rejected`, or `Withdrawn`.
  - `state(p, today)` — returns `"Archived"`, `"Matured"` (`maturity <= today`), `"Expired"` (`expiry < today`), `"Upcoming"` (`start > today`), or `"Active"`.
  - `nextDue(p)` — returns the earliest unpaid scheduled due date within `expiry`, `maturity`, and `payUntil` (or `""`).
  - `timeline(p, today)` — returns phase (`"Paying"`, `"Waiting"`, `"Income"`, or lifecycle state), derived dates, remaining instalment count/cost, `nextDue`, and `nextPayout` (or `null` for manual terms).
  - `milestones(p, today)` — returns chronologically sorted upcoming `Premium`, `Waiting`, `Income` / `Money-back`, `Expiry`, `Maturity`, and open claim `Follow-up` events.
  - `annualCost(p, today)` — returns annualized premium (`premium * (12 / step)`) only for active recurring policies with payments still due.

## Life Term Math (`terms.ts`)

- **`intervals`**: `{ Monthly: 1, Quarterly: 3, "Half-yearly": 6, Yearly: 12, "One-time": 0 }`.
- **`hasTerm(p)`**: `true` for `Maturity` and `Income` plans.
- **`anniversary(start, months)`**: Computes each date directly from `start` using UTC clamping (`Math.min(day, endOfMonth)`), avoiding February drift in subsequent months or leap years. Returns `""` if the result exceeds year `9999`.
- **`termDates(p)`**: Computes `{ totalPayments, years, lastPremium, waitingStarts, target, firstDue }` or `null` when invalid (`One-time` requires `payingYears === 0`; recurring requires an integer `totalPayments > 0`; total years `1–120`).
- **`nextPayout(p, today)`**: Next annual `Income` payout starting at `years`, or next `Money-back` payout every `payoutEvery` years strictly before `years`, bounded by `expiry`.
- **`licExamples`**: Timing-only presets for Jeevan Labh, New Money Back, and Jeevan Utsav (no benefit or rate guarantees).

## Live-Write & Backup Validation (`write-validation.ts`, `backup.ts`, `file-data.ts`)

- **`insuranceRequestDay(request)`**: Resolves the client's civil `YYYY-MM-DD` from `X-LifeOS-Timezone` (validated with `validateIanaTimezone`, falling back to `"UTC"`) using the server clock.
- **`policyWriteIssue(p, day, previous?)`**: Applied only to live writes (not backups): locks `currency` once `previous.payments` or `previous.claims` is non-empty, and rejects future `payments[].paid` or `claims[].date` values relative to `day`.
- **`decodeInsuranceFile(data)`**: Rejects non-strings, oversized strings, empty payloads, decoded sizes above `maxBytes` (10 MiB), and non-canonical base64 (checking `bytes.toString("base64") === data` so padding tricks cannot bypass the limit).
- **`validateInsuranceBackup(rows)`**: Ensures every `insurance_file` row has a unique `key` and valid base64 payload, matches each policy's `kind: "file"` document `id` to an exact decoded byte length, and leaves zero orphaned blobs.

## Document Library & Chunked Uploads (`documents.ts`, `upload-parts.ts`, `document-store.ts`)

- **Constants**: `permanentCategories` (`["Policy documents", "Renewal receipts", "Other"]`), `maxFileMiB = 10`, `maxBytes = 10 * 1024 * 1024`, `uploadPartBytes = 384 * 1024` (multiple of 3 so base64 parts concatenate cleanly without padding), and `uploadPartChars = (uploadPartBytes / 3) * 4`.
- **Schemas**: `InsuranceFileSchema` (`{ key: uuid, data }`), `libraryFields` (up to `80` custom categories and `500` discriminated `link`/`file` entries), `documentWrites` (`create-category`, `rename-category`, `delete-category`, `upload-document`, `add-link`, `update-document`, `delete-document`), `documentReads` (`document-categories`, `documents`, `download-document`, `view-document`), and `isDocumentWrite(action)`.
- **Legacy migration**: `documentsOf(p)` surfaces a pre-library `payload.document` HTTPS URL as document ID `"legacy"`. On the first document edit in `writeDocument()`, `"legacy"` is promoted to a UUID and `payload.document` is cleared.
- **Filenames**: Reuses `validateDocumentFilename` from `@/lib/expense-spaces/document-filename` and rejects `"."` and `".."`.
- **Chunked staging (`acceptUploadPart`)**: Stores in-flight parts in `insurance_uploads` with a 15-minute TTL index on `expiresAt`. Each upload is bound to `{ policyId, version, total, metadata }` via `subdocumentVersion()`. Parts must arrive sequentially matching `nextOffset`; only the final request atomically removes the staging doc (`findOneAndDelete`) and proceeds to the policy CAS write.
- **Optimistic concurrency (`writeDocument`)**:
  - Requires a valid `version` matching `recordVersion(record)` (sent via `If-Match` on `POST /api/insurance/[id]/documents`).
  - Inserts any new `insurance_file` blob before `casUpdateRecord()`. If CAS returns `CONFLICT`, deletes the unreferenced blob.
  - Deletes removed `insurance_file` blobs after `casUpdateRecord()` succeeds.
  - Detects MIME type from magic bytes (`%PDF-`, PNG, JPEG, GIF, RIFF/WEBP, else `application/octet-stream`).
- **Cascade cleanup**: `removePolicyFiles(db, payload)` removes all `insurance_file` documents referenced by a policy's `kind: "file"` entries.
- **Handlers**: `documentHandlers()` exports all read and write actions for the CLI adapter.

## Usage Example

```ts
import { PolicySchema, nextDue, milestones } from "@/lib/insurance/model";
import { policyWriteIssue } from "@/lib/insurance/write-validation";

const policy = PolicySchema.parse({
  name: "Term Cover",
  insurer: "Example Life",
  category: "Life",
  currency: "INR",
  cover: 10000000,
  premium: 24000,
  frequency: "Yearly",
  termType: "Maturity",
  payingYears: 15,
  waitingYears: 5,
  start: "2026-01-15",
});

const issue = policyWriteIssue(policy, "2026-12-28");
if (issue) throw new Error(issue);

const due = nextDue(policy); // "2026-01-15"
const upcoming = milestones(policy, "2026-12-28");
```

## Tests

Run all focused unit tests in this directory:

```bash
NODE_ENV=test pnpm vitest run src/lib/insurance
```
