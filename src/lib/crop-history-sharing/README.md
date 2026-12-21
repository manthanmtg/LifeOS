# Crop History Sharing (`src/lib/crop-history-sharing`)

Server-only (`import "server-only"`) helpers for managing and reading tokenized, read-only public share links for the **Crop History** module.

## Overview

| File       | Role                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------- |
| `state.ts` | Share-link lifecycle, HMAC token derivation, authorization, restore locking, and config sanitization.   |
| `read.ts`  | Allowlisted MongoDB projection and report assembly for `/shared/crop-history/[token]` server rendering. |

Both files treat `system` (`_id: "global"`), `content` (`module_type: "crop_history"`), and `crop_history_share_control` (`_id: "restore"`) as their backing MongoDB collections.

## Environment Variables

| Variable                       | Default  | Behavior                                                                                       |
| ------------------------------ | -------- | ---------------------------------------------------------------------------------------------- |
| `CROP_HISTORY_SHARING_ENABLED` | `"true"` | Must equal `"true"`; any other value disables both `authorize()` and `manage()`.               |
| `JWT_SECRET`                   | Required | HMAC-SHA256 signing key used to derive the 43-character base64url token from the stored nonce. |

## Security & Token Model

- **No raw token storage**: `system.cropHistoryShare` stores `{ nonce, tokenHash, revision, paused, includeNotes, createdAt }`. Tokens are re-derived via `HMAC-SHA256(JWT_SECRET, "crop-history-share:all:v2:" + nonce)` (base64url) and verified against the stored SHA-256 `tokenHash`.
- **Token format**: Strictly validated with `/^[\w-]{43}$/` before any database lookup.
- **Scoped authorization**: `authorize()` returns `null` when sharing is disabled, `JWT_SECRET` is unset, a restore is in progress, the link is paused, `moduleRegistry["crop-history"].enabled !== true`, or the derived token hash mismatches.
- **Optimistic concurrency**: `manage()` guards writes with `cropHistoryShareEpoch` and `cropHistoryShare.revision`, throwing `ShareError(409, ...)` on concurrent edits. Creating links also unsets legacy `cropHistoryShares` so old crop-specific tokens cannot authorize the full module.
- **Fail-closed restore guard**: `withRestoreGuard()` inserts a lock document `{ _id: "restore" }` in `crop_history_share_control` (throwing `ShareError(503, ...)` on duplicate key `11000`), revokes share fields before and after the restore callback, rotates `cropHistoryShareEpoch`, and removes the lock in `finally`. If cleanup fails, the lock stays in place until operator recovery.
- **No accidental leakage**: `stripSharing()` removes `cropHistoryShare`, `cropHistoryShares`, and `cropHistoryShareEpoch` from serialized `system` docs in API responses, exports, and imports.

## Lifecycle Flow

```mermaid
flowchart LR
  Admin["Admin /api/crop-history/shares"] -->|"GET / POST / PATCH / DELETE"| Manage["manage(db, method, input)"]
  Manage -->|"Reads/writes cropHistoryShare"| System[("MongoDB: system")]
  Public["/shared/crop-history/[token]"] --> Read["readReport(token, mode, query)"]
  Read --> Auth["authorize(db, token)"]
  Auth -->|"Checks lock"| Control[("crop_history_share_control")]
  Auth --> System
  Read -->|"Literal $getField projection"| Content[("MongoDB: content")]
```

## Exported API

### `state.ts`

- `sharingEnabled(): boolean` — checks `CROP_HISTORY_SHARING_ENABLED`.
- `ShareError(status, message)` — typed error carrying an HTTP status code (`404`, `409`, `422`, `503`).
- `stripSharing(doc)` — returns a shallow copy without `cropHistoryShare`, `cropHistoryShares`, or `cropHistoryShareEpoch`.
- `restoring(db): Promise<boolean>` — reports whether the restore lock document exists.
- `withRestoreGuard(db, replace)` — acquires the restore lock, revokes links before and after `replace()`, and rotates `cropHistoryShareEpoch`.
- `authorize(db, token)` — returns `{ crops, areas, revision, includeNotes, epoch }` or `null`.
- `manage(db, method, input)` — handles `GET`, `POST`, `PATCH`, and `DELETE` share operations with revision/epoch guards.

`GET`, `POST`, and `PATCH` return `{ revision, createdAt, includeNotes, status, spreadsheetPath?, easyReadPath? }`. The path fields are omitted when paused or when the derived token no longer matches `tokenHash` (for example after rotating `JWT_SECRET`). `DELETE` returns `null`.

### `read.ts`

- `readReport(token, mode, query): Promise<Report | null | "error">`
  - Returns `null` when unauthorized, disabled, restoring, or if the share scope changes mid-read.
  - Returns `"error"` on unexpected failures (logging `[crop-history] SHARE_READ_FAILED` without record values or tokens).
  - First reads only `payload.crop_id` and `payload.schedule_period` keys, computes opaque per-crop selection keys (`SHA-256(token + "." + cropId)` truncated to 16 base64url chars), then loads only the visible period window using `$getField` / `$literal` projections so dotted field or area IDs are handled literally and unconfigured cells are never fetched.
  - Re-checks `authorize()` with `isDeepStrictEqual` and `restoring()` after fetching to prevent serving stale or mid-revoke data.
  - In `development`, wraps the returned promise with `AsyncResource.bind` so React RSC traces do not serialize intermediate awaited MongoDB results.

## Usage Examples

### Manage shares in an admin route

From [`src/app/api/crop-history/shares/route.ts`](../../app/api/crop-history/shares/route.ts):

```ts
import { getDb } from "@/lib/mongodb";
import {
  manage,
  ShareError,
  sharingEnabled,
} from "@/lib/crop-history-sharing/state";

if (!sharingEnabled()) return ApiError("Sharing is unavailable.", 503);
try {
  const share = await manage(await getDb(), "POST", { includeNotes: false });
  return ApiSuccess({ share });
} catch (error) {
  if (error instanceof ShareError) return ApiError(error.message, error.status);
  throw error;
}
```

### Read a shared report in a Server Component

From [`src/app/shared/crop-history/[token]/report.tsx`](../../app/shared/crop-history/%5Btoken%5D/report.tsx):

```ts
import { readReport } from "@/lib/crop-history-sharing/read";

const report = await readReport(token, mode, {
  crop: first("crop"),
  through: first("through"),
  season: first("season"),
  compare: first("compare"),
  seasons: first("seasons"),
});
```

### Sanitize exports/imports

Used by [`src/app/api/system/route.ts`](../../app/api/system/route.ts), [`src/app/api/export/route.ts`](../../app/api/export/route.ts), and [`src/app/api/import/route.ts`](../../app/api/import/route.ts):

```ts
import {
  stripSharing,
  withRestoreGuard,
} from "@/lib/crop-history-sharing/state";

const safeSystem = systemDocs.map(stripSharing);

await withRestoreGuard(db, async () => {
  // Replace system and content collections safely
});
```

## Tests

```bash
NODE_ENV=test pnpm vitest run src/lib/crop-history-sharing
```
