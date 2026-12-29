# CLI Server Layer (`src/lib/cli`)

Server-side engine for the LifeOS `lifeos` CLI API (`/api/cli/v1/*`), token and device-login lifecycle (`/api/admin/cli-token/*`, `/api/admin/cli-device/*`), capability catalog, guarded request dispatcher, and module adapters.

For the authoritative wire contract and agent-facing usage guide, see [`docs/cli-api.md`](../../../docs/cli-api.md) and [`cli/README.md`](../../../cli/README.md).

## Dispatch Flow

`dispatchCliRequest` (`dispatch.ts`) executes checks in strict order so authentication runs before catalog or record resolution, emits structured rollout logs (`logCliAccess`), and records module analytics via [`src/lib/metrics/server.ts`](../metrics/server.ts) for authenticated, available actions.

```mermaid
flowchart LR
  Req["HTTP Request (/api/cli/v1/resources/:resource/:action)"] --> Flag["1. LIFEOS_CLI_ENABLED !== 'false'"]
  Flag --> Ver["2. X-LifeOS-CLI-Version major check (426)"]
  Ver --> Auth["3. Bearer PAT only -> verifyCliBearer (no cookies/JWT)"]
  Auth --> Cat["4. Catalog resolution (resource, action, state)"]
  Cat --> Mod["5. assertModulesEnabled (owner + requiredModules)"]
  Mod --> Mode["6. Token mode check (write needs write token)"]
  Mode --> Body["7. readBoundedBody + parseCliBody + required id/parentId/version/confirmation"]
  Body --> Handler["8. Adapter handler -> cliSuccessBody / cliErrorBody"]
  Handler --> Log["logCliAccess + recordOperation"]
```

## File Map

| File                   | Role                                                                                                                                                                              |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dispatch.ts`          | `dispatchCliRequest`, `isCliEnabled`, `assertCompatibleClient`, `extractCliAuthorization`, `parseCliBody`, `getHandlerIndex`, and `cliResponseHeaders`.                           |
| `catalog.ts`           | Core `cliResources`, `excludedSurfaces`, `getCliResource`, `getCliAction`, `listCliResourceNames`, `listCliResourceActions`, `cliModuleDescriptors`, and expense schemas.         |
| `catalog-extended.ts`  | Extended resource descriptors imported by `catalog.ts` (portfolio, finance, analytics, shopping, AI usage, vehicle, slides, bills, warranty).                                     |
| `insurance-actions.ts` | Shared filter definitions, Zod input schemas, write fields, and action descriptors for the `insurance` CLI resource.                                                              |
| `types.ts`             | Wire protocol DTOs (`CliActionState`, `CliFilterDescriptor`, `CliActionDescriptor`, `CliResourceDescriptor`, `CliModuleDescriptor`, `CliExcludedSurface`, `CliErrorCode`).        |
| `errors.ts`            | `CliApiError`, `CliErrors` constructors, `CLI_FAILURE_TABLE` (HTTP status + exit code), `cliSuccessBody`, `cliErrorBody`, `zodDetails`, and Levenshtein `closestNames`.           |
| `body.ts`              | `DEFAULT_BODY_LIMIT_BYTES` (256 KiB) and `readBoundedBody` streaming reader that cancels oversized requests before full buffering.                                                |
| `version.ts`           | Canonical SHA-256 `recordVersion` / `subdocumentVersion`, `stripUndefinedDeep`, `stableStringify`, keyset cursor codecs (`encodeCursor`, `decodeCursor`), and `fetchContentPage`. |
| `token.ts`             | Named multi-token PAT lifecycle in `cli_credentials` (digest-only SHA-256 storage, constant-time match, lazy `"default"` migration, cap of 10).                                   |
| `device.ts`            | Cross-machine device login flow in `cli_device_logins` (`startDeviceLogin`, `pollDeviceLogin`, `approveDeviceLogin`, `denyDeviceLogin`, `getDeviceLoginByUserCode`).              |
| `admin-auth.ts`        | `requireBrowserSession`, `isAdminAuthCheck`, and `noStoreJson` guard for `/api/admin/cli-token/*` (cookie session only; rejects bearer PATs).                                     |
| `release.ts`           | `CLI_CLIENT_VERSION`, wheel/sdist filename and path helpers, `requestOrigin`, and `getCliReleaseInfo` with SHA-256 digests from `public/cli/`.                                    |
| `adapters/`            | 34 adapter modules backing 43 wired resources (41 in `dispatch.ts`'s loop plus `maintenance` and `expenses`).                                                                     |

## Auth, Tokens & Device Login

- **PAT lifecycle (`token.ts`)**: Stored in MongoDB collection `cli_credentials` (isolated from `system`, `content`, and `metrics`). Tokens use the `lifeos_pat_` prefix followed by a 43-character base64url secret (32 random bytes). Only the SHA-256 hex digest is stored; plaintext is returned once on issuance. Up to `CLI_TOKEN_MAX_COUNT = 10` tokens are allowed, with `30` or `90` day lifetimes.
- **Management boundary (`admin-auth.ts`)**: Browser management routes require an HTTP-only `lifeos_token` cookie with `sub === "admin"` and reject any `Authorization` header. `isAdminAuthCheck` checks `"requestId" in value && value.ok === true` so a `NextResponse` 401 is never mistaken for an authenticated result.
- **Device flow (`device.ts`)**: Stored in `cli_device_logins` with a 10-minute TTL (`DEVICE_LOGIN_TTL_MS`). `generateUserCode` produces unambiguous `XXX-XXX` codes; `deviceCode` is stored only as a SHA-256 digest. On approval, the minted PAT is sealed via [`src/lib/secret-box.ts`](../secret-box.ts) (AES-256-GCM) until picked up once by `pollDeviceLogin`.
- **Bearer extraction (`dispatch.ts`)**: `extractCliAuthorization` rejects missing headers, cookies without bearer, mixed cookie + bearer requests, and JWTs starting with `eyJ`.

## Request Limits, Versioning & Pagination

- **Body limits (`body.ts`, `dispatch.ts`)**: Default limit is `DEFAULT_BODY_LIMIT_BYTES` (`256 * 1024` bytes). Upload-capable resources (`health`, `insurance`, `fitness.bca`, `people`, `blog`, `slides`, `bills`, `warranty`, `expense-spaces`, `expense-spaces.entries`) allow up to `15 * 1024 * 1024` bytes (`HEALTH_BODY_LIMIT_BYTES`).
- **Record versions (`version.ts`)**: `recordVersion` hashes `{ payload, is_public, created_at, updated_at }` via `stableStringify` into `v1-<32 hex>`. Always run `stripUndefinedDeep` before MongoDB inserts so `undefined` is not stored as BSON `null`, which would cause false optimistic-concurrency conflicts.
- **Keyset cursors (`version.ts`)**: `encodeCursor` / `decodeCursor` encode `{ v: 1, r, k, f }` as base64url JSON and validate resource match plus `filterFingerprint` on reuse. `parseLimit` accepts integers `1..100` (default `50`).
- **Client version (`dispatch.ts`, `release.ts`)**: `CLI_API_VERSION = 1`. Clients sending `X-LifeOS-CLI-Version` with a different major receive `426 INCOMPATIBLE_VERSION`. `CLI_CLIENT_VERSION` in `release.ts` is test-pinned to `cli/pyproject.toml` and the artifacts committed under `public/cli/`.

## Error Codes & Exit Table

Defined by `CLI_FAILURE_TABLE` in `errors.ts`. Every response carries `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`.

| Code                   | HTTP Status | CLI Exit |
| ---------------------- | ----------- | -------- |
| `INVALID_INPUT`        | `400`       | `2`      |
| `INPUT_TOO_LARGE`      | `413`       | `2`      |
| `VALIDATION_FAILED`    | `422`       | `2`      |
| `RESOURCE_UNKNOWN`     | `404`       | `2`      |
| `ACTION_UNKNOWN`       | `404`       | `2`      |
| `INVALID_TOKEN`        | `401`       | `3`      |
| `INSUFFICIENT_SCOPE`   | `403`       | `4`      |
| `MODULE_DISABLED`      | `403`       | `4`      |
| `RECORD_NOT_FOUND`     | `404`       | `5`      |
| `CONFLICT`             | `409`       | `6`      |
| `MODULE_NOT_ELIGIBLE`  | `422`       | `7`      |
| `ACTION_NOT_ELIGIBLE`  | `422`       | `7`      |
| `ACTION_PLANNED`       | `501`       | `7`      |
| `CLI_DISABLED`         | `404`       | `8`      |
| `INCOMPATIBLE_VERSION` | `426`       | `8`      |
| `RATE_LIMITED`         | `429`       | `9`      |
| `SERVICE_UNAVAILABLE`  | `503`       | `9`      |
| `INTERNAL_ERROR`       | `500`       | `9`      |

## Adapters (`src/lib/cli/adapters/`)

`getHandlerIndex()` maps every `available` `<resource>:<action>` pair to a single adapter function:

- **Generic content adapter (`content.ts`)**: Shared CRUD, cursor pagination, `PROTECTED_RECORD_FIELDS` stripping (`module_type`, `is_public`, `created_at`, `updated_at`, `_id`), `CliDateInputSchema` / `normalizeCliDate`, filter parsers, and CAS updates (`casUpdateRecord`). Directly backs `calendar`, `journal`, `places`, and `trips`.
- **Dedicated adapters (33 files)**: `ai-usage`, `analytics`, `bills` (also `bills.folders`), `binge`, `blog`, `bookshelf`, `calculators`, `compass`, `crop-history`, `emi-tracker`, `expense-spaces` (also `expense-spaces.entries`), `expenses`, `fitness` (`fitness`, `fitness.bca`, `fitness.weigh-ins`), `habits`, `health`, `ideas`, `insurance`, `lending`, `maintenance`, `notes`, `people`, `portfolio`, `rain` (`rain-tracker`, `rain-tracker.entries`), `reading`, `recurring-expenses`, `reminders`, `shopping-list`, `slides`, `todo`, `vehicle`, `warranty`, `whiteboard`, and `wishlist` (`wishlist`, `wishlist.items`).

## Routes & Admin Pages

- **Data & discovery API**: `src/app/api/cli/v1/{capabilities,session}/route.ts`, `src/app/api/cli/v1/resources/[resource]/[action]/route.ts`, `src/app/api/cli/v1/device/{start,poll}/route.ts`.
- **Distribution API**: `src/app/api/cli/{install-info,wheel}/route.ts`.
- **Admin management API**: `src/app/api/admin/cli-token/route.ts`, `src/app/api/admin/cli-token/[tokenId]/{route,revoke/route,rotate/route}.ts`, `src/app/api/admin/cli-device/{approve,deny}/route.ts`.
- **Admin pages**: `/admin/cli/link` (same-machine loopback login) and `/admin/cli/device` (cross-machine device approval).

## Example Usage

Dispatch a CLI resource request inside an API route handler:

```ts
import { NextResponse } from "next/server";
import { cliResponseHeaders, dispatchCliRequest } from "@/lib/cli/dispatch";

export async function POST(
  request: Request,
  context: { params: Promise<{ resource: string; action: string }> },
) {
  const { resource, action } = await context.params;
  const result = await dispatchCliRequest({ resource, action, request });
  return NextResponse.json(result.body, {
    status: result.status,
    headers: {
      ...cliResponseHeaders(),
      "X-Request-Id": result.requestId,
    },
  });
}
```

Protect an admin token-management endpoint with the browser-session guard:

```ts
import {
  isAdminAuthCheck,
  noStoreJson,
  requireBrowserSession,
} from "@/lib/cli/admin-auth";
import { listCliTokenMetadata } from "@/lib/cli/token";

export async function GET(request: Request) {
  const auth = await requireBrowserSession(request);
  if (!isAdminAuthCheck(auth)) return auth;
  const tokens = await listCliTokenMetadata();
  return noStoreJson({ tokens }, 200, auth.requestId);
}
```

## Tests

Run the server CLI test suite (uses the in-memory mock helper in `__tests__/mongo-mock.ts`):

```bash
NODE_ENV=test pnpm vitest run src/lib/cli
```

Keep catalog changes aligned with `src/registry.ts` and `public/cli/` artifacts; parity and release consistency are enforced by `__tests__/catalog.test.ts` and `__tests__/release.test.ts`.
