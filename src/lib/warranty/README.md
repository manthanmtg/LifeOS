# Warranty Helpers (`src/lib/warranty`)

Shared coverage-status, document-preview, and upload-validation helpers for the **Warranty** module, dashboard widget summary, and briefing signals.

## Overview

| File          | Runtime     | Role                                                                                         |
| ------------- | ----------- | -------------------------------------------------------------------------------------------- |
| `coverage.ts` | Isomorphic  | Computes coverage status, remaining days, per-item breakdowns, and compact widget summaries. |
| `files.ts`    | Isomorphic  | Defines the upload size cap and safe preview/response MIME-type allowlist.                   |
| `uploads.ts`  | Server-only | Validates base64 document uploads (`import "server-only"`) and re-exports preview detection. |

`coverage.ts` and `files.ts` have no server-only dependencies and are safe to import in client components. `uploads.ts` uses Node's `Buffer` and `import "server-only"`.

## Coverage Status Rules (`coverage.ts`)

Date math uses UTC midnight (`${date}T00:00:00Z`) rounded to whole days (`86_400_000` ms) from caller-supplied `YYYY-MM-DD` strings.

| Condition                          | `status`   | `daysRemaining`                 |
| ---------------------------------- | ---------- | ------------------------------- |
| Missing `start_date` or `end_date` | `unknown`  | `null`                          |
| `coverage.start_date > today`      | `upcoming` | Days from `today` to `end_date` |
| `daysRemaining < 0`                | `expired`  | Negative integer                |
| `0 <= daysRemaining <= 30`         | `expiring` | `0` to `30`                     |
| `daysRemaining > 30`               | `active`   | `> 30`                          |

### Exported API

- **Types**:
  - `WarrantyCoverageStatus` — `"unknown" | "upcoming" | "active" | "expiring" | "expired"`
  - `WarrantyCoverageLike` — `{ id?, label, start_date?, end_date?, archived?, reminder_enabled?, reminder_offsets_days? }`
  - `CoverageStatus` — `{ status: WarrantyCoverageStatus; daysRemaining: number | null }`
  - `WarrantySummary` — `{ tracked_items: number; expiring_items: number; next_expiry: { item_id, item_name, coverage_id, coverage_label, end_date, days_remaining } | null }`
- **`getCoverageStatus(coverage, today): CoverageStatus`** — evaluates a single coverage entry against `today` (`YYYY-MM-DD`).
- **`summarizeWarrantyItem(item, today)`** — returns counts across all five `WarrantyCoverageStatus` buckets for non-archived coverages. When an item has no active coverages, `unknown` is set to `1`.
- **`buildWarrantySummary(items, today): WarrantySummary`** — filters to non-archived items whose `ownership_status` is `"owned"` (or omitted), skips archived coverages, coverages with `reminder_enabled === false`, and entries missing `id` or `end_date`, counts `expiring_items`, and selects the earliest `next_expiry` among `active` and `expiring` coverages (tie-broken by `end_date`, `item_name`, `item_id`, `coverage_id`).

## File & Upload Rules (`files.ts`, `uploads.ts`)

### `files.ts`

- **`WARRANTY_MAX_FILE_SIZE`** — `5 * 1024 * 1024` bytes (5 MB).
- **`WARRANTY_PREVIEW_CONTENT_TYPES`** — `Set` containing `application/pdf`, `image/jpeg`, `image/png`, `image/gif`, and `image/webp`.
- **`canPreviewWarrantyDocument(contentType): boolean`** — case-insensitive membership check against `WARRANTY_PREVIEW_CONTENT_TYPES`.
- **`safeWarrantyResponseContentType(contentType): string`** — returns the lowercased MIME type if previewable, otherwise `"application/octet-stream"`.

### `uploads.ts`

- **Type**: `ParsedWarrantyUpload` — `{ filename: string; content_type: string; data: string; size: number }`.
- **Re-export**: `canPreviewWarrantyDocument` from `./files`.
- **`parseWarrantyUpload(value): ParsedWarrantyUpload`** — validates an untrusted upload body:
  - Must be a plain object (`"Upload body must be an object"`).
  - `filename` must be a trimmed non-empty string up to 255 characters without `\`, `/`, or ASCII control characters (`\u0000`–`\u001F`, `\u007F`) (`"Invalid filename"`).
  - `data` must be non-empty canonical base64 whose length is divisible by 4 and round-trips identically via `Buffer.from(data, "base64").toString("base64")` (`"Document data must be canonical base64"`).
  - Decoded byte length must not exceed `WARRANTY_MAX_FILE_SIZE` (`"File exceeds 5 MB limit"`).
  - `content_type` is trimmed and checked against a `type/subtype` regex; missing or invalid values fall back to `"application/octet-stream"`.

## Consumers

| Consumer                                                                                                                           | Uses                                        |
| ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| [`src/app/api/warranty/route.ts`](../../app/api/warranty/route.ts)                                                                 | `getCoverageStatus`                         |
| [`src/app/api/warranty/[id]/documents/route.ts`](../../app/api/warranty/%5Bid%5D/documents/route.ts)                               | `parseWarrantyUpload`                       |
| [`src/app/api/warranty/[id]/documents/[documentId]/route.ts`](../../app/api/warranty/%5Bid%5D/documents/%5BdocumentId%5D/route.ts) | `safeWarrantyResponseContentType`           |
| [`src/app/api/widgets/summary/route.ts`](../../app/api/widgets/summary/route.ts)                                                   | `buildWarrantySummary`                      |
| [`src/lib/dashboard/briefing.ts`](../dashboard/briefing.ts)                                                                        | `getCoverageStatus`, `WarrantyCoverageLike` |
| [`src/modules/warranty/Details.tsx`](../../modules/warranty/Details.tsx)                                                           | `getCoverageStatus`                         |
| [`src/modules/warranty/inventory.ts`](../../modules/warranty/inventory.ts)                                                         | `getCoverageStatus`                         |
| [`src/modules/warranty/Documents.tsx`](../../modules/warranty/Documents.tsx)                                                       | `canPreviewWarrantyDocument`                |

## Usage Examples

### Evaluate coverage status for a list or widget

```ts
import {
  buildWarrantySummary,
  getCoverageStatus,
} from "@/lib/warranty/coverage";

const today = new Date().toISOString().slice(0, 10);
const status = getCoverageStatus(coverage, today);
// => { status: "expiring", daysRemaining: 14 }

const summary = buildWarrantySummary(items, today);
// => { tracked_items: 4, expiring_items: 1, next_expiry: { ... } }
```

### Validate an uploaded document (server route)

```ts
import { ApiError } from "@/lib/api-response";
import { parseWarrantyUpload } from "@/lib/warranty/uploads";

try {
  const uploaded = parseWarrantyUpload(body);
  // uploaded: { filename, content_type, data, size }
} catch (error) {
  const message =
    error instanceof Error ? error.message : "Invalid document upload";
  return ApiError(message, message === "File exceeds 5 MB limit" ? 413 : 400);
}
```

### Serve a stored document safely

```ts
import { safeWarrantyResponseContentType } from "@/lib/warranty/files";

return new Response(Buffer.from(payload.data, "base64"), {
  headers: {
    "Content-Type": safeWarrantyResponseContentType(payload.content_type),
    "Content-Length": String(payload.size),
    "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(payload.filename)}`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  },
});
```

## Tests

```bash
NODE_ENV=test pnpm vitest run src/lib/warranty
```
