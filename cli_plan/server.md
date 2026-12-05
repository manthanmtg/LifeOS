# Same-server API and PAT lifecycle

## Existing boundaries

`src/proxy.ts` verifies the `lifeos_token` cookie, can synthesize a session in development and checks Origin or Referer on API mutations. Both content GET handlers verify the cookie again to decide whether private records can be returned. Some specialized handlers do their own admin checks too. Adding bearer handling solely to the proxy would give inconsistent reads. Issuing browser JWTs to CLI users would couple revocation to the seven-day browser session.

Add two small boundaries inside the existing app. Keep cookie management under `/api/admin/cli-token` and bearer operations under `/api/cli/v1/`. Both call server-only services directly. Python communicates over HTTPS and never knows the Mongo URI, admin password, or JWT secret.

## Settings and persistence

| Method on /api/admin/cli-token | Request                                                                                                                           | Result                                                                                                      |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| GET                            | Verified browser session                                                                                                          | 200 metadata: state (absent/active/expired/revoked), generation ID, mode, createdAt, expiresAt, lastUsedAt. |
| POST                           | JSON with mode (read or write), lifetimeDays (30 or 90), expectedGeneration (null for first issuance, otherwise last observed ID) | 201 metadata plus one-time plaintext token. Use the same operation for replacement.                         |
| DELETE                         | JSON with expectedGeneration                                                                                                      | 200 revoked metadata. A repeated revoke of the same generation succeeds. A stale generation returns 409.    |

Implement in `src/app/api/admin/cli-token/route.ts` and `src/lib/cli/token.ts`. Put the singleton in Mongo collection `cli_credentials` with fixed string `_id: "admin"`, random generation UUID, SHA-256 digest of the opaque token, mode, timestamps and state. Generate 32 bytes with Node crypto, encode base64url and prepend `lifeos_pat_`. Hash the entire prefixed token. Its random entropy permits a hash verifier without password hashing or reversible encryption. Verify the format and length before a constant-time equal-length digest comparison. Treat expired, absent, revoked or malformed credentials identically (401). Mongo failure gives a service error, never anonymous access. Read from the primary per request. Revocation affects subsequent authorization checks. An already authorized operation may finish.

For first issue, insert at the fixed ID and convert duplicate-key to 409. For replacement, condition one findOneAndUpdate on the expected generation, replace digest and metadata atomically and return the new secret only after acknowledgement. Revoke by matching generation, clearing digest and marking revoked. Keep the tombstone for stale-tab detection. Update lastUsedAt at most every five minutes using a generation-conditional update. Never resurrect a rotated credential. If a create response is lost, reload metadata and rotate again. Keep PAT storage outside system/content/metrics, which are exported and imported by the app. Test that ordinary backups, discovery and system-settings responses contain neither plaintext nor digest.

Add a CLI Access section to `src/app/admin/settings/page.tsx` backed by `src/components/settings/CliAccessSettings.tsx`. Fetch metadata separately from global Settings. Default to read-only, 90 days. Explain that write also includes read. Show expiry, last use, mode and the number of active tokens (zero or one). Show replacement/revoke impact and require confirmation. Disable duplicate submits, render a skeleton and inline errors, reload on conflict, and offer copy plus a hidden-input login example. Clear revealed plaintext on dismissal/unmount. Keep it out of localStorage, URLs, analytics, logs and server-rendered markup. Use no-store on all responses including management errors.

## Routing and authorization

1. In the proxy, recognize the **exact** management path before dev bypass. Require a real signed admin session there for every method, keep the existing same-origin check for mutations and repeat the session role check in the handler. Reject mixed PAT/session requests there. Cookie access to existing routes follows existing rules.
2. Route only the exact `/api/cli/v1` path or slash-delimited descendants to the CLI handler ahead of dev-cookie injection and browser CSRF checks. These endpoints accept only an explicit Authorization bearer PAT. A cookie alone, a JWT in the bearer header or a request carrying both credentials fails. CLI calls never receive a browser session. Do not apply a global “Authorization header skips CSRF” condition.
3. Add `src/app/api/cli/v1/capabilities/route.ts`, `.../session/route.ts` and `.../resources/[resource]/[action]/route.ts`. A single guarded dispatcher in `src/lib/cli/dispatch.ts` handles data operations. Authenticate before returning catalog or resolving an ID. For feature-enabled requests check action eligibility, current module enablement and token mode before calling the service. Include enabled dependencies for operations crossing modules. Reuse `getDisabledModules` semantics. Missing module config uses the registry default of enabled. A settings read failure yields 503.
4. Bind resource and action to an explicit server adapter. Ordinary content adapters use fixed module types and explicit readable/writable field sets. Domain adapters call functions extracted from the corresponding route or module with typed parameters. Keep the browser handler responsible for its cookie checks and wire format. Never forward credentials internally, accept arbitrary service URLs, synthesize a browser cookie, or pass through a Mongo query supplied by the client.
5. Query by module type and record ID together. Include parent ID on child resources and enforce domain ownership before projecting data. Never accept client-provided module_type, visibility, timestamps or protected system fields through ordinary writes. Map actions that change publication to dedicated commands. Add `Cache-Control: private, no-store` and a generated request ID throughout. Cap request bytes while reading, including chunked input. Apply per-action size limits and the existing domain file restrictions. Return 413 before buffering oversized payloads.

## Wire contract for v1

- GET `session` returns API major, generation ID, mode and expiry. GET `capabilities` returns `{apiVersion:1,modules:[...],resources:[...]}` inside the success envelope. Each module carries slug, status and reason. Each resource has a stable name, owning slug, summary and actions. An action describes name, read/write requirement, HTTP method, identifier/parent requirements, input schema, filters, output kind, table columns, state, reason, UI hint and effective access. Include examples and JSON Schema for file/stdin consumers. Use a separate bounded file transport descriptor for binary operations. Catalog values are data, never executable paths or code.
- Address all operations as `/api/cli/v1/resources/{resource}/{action}`. For reads use GET with `id`, `parentId`, cursor and declared filters as query parameters. Custom operations needing structured input use POST, including pure computations if declared read-mode. For creates/updates/deletes and domain actions use POST JSON `{id?,parentId?,input:{...},version?}`. The action determines semantics and status. Downloads return the declared content type and a sanitized disposition. Upload uses multipart with a bounded file part and the same validated identifiers/metadata. Do not encode large files into ordinary list output.
- Success returns `{"success":true,"data":...,"meta":{"apiVersion":1,"requestId":"..."}}`. Lists use data arrays and `meta.nextCursor` (null at end). Creates return 201, patches return the updated projection, deletes return 200 with the deleted ID. Entities use string `id`, a version token for mutable records and action-specific fields under `payload`. A summary row can omit large and private fields. Detail schemas document their projection.
- Use keyset pagination with default 50, maximum 100. For content sort by descending \_id with the compound index (module_type, \_id). Add a date index if required by measured Expenses filters. Encode version, resource, last key and filter fingerprint in an opaque cursor, validate every decoded field and rebuild the filter server-side. Invalid or reused-with-different-filter cursors return 400. Domain lists may use their native sort plus a unique tie-breaker. Pages reflect live data, with no snapshot guarantee.
- For generic patches load the typed document, merge allowed top-level fields, validate the resulting payload with its Zod schema and update just the touched validated fields. Preserve unknown legacy fields in storage. Reject unsupported inputs including unsafe nested keys and empty patches. Validate current-record shape and return a repair hint for incompatible legacy rows, while allowing reads. Use native revision checks where present. For ordinary records derive version from a canonical digest of the stored payload, visibility and timestamp. Compare the submitted version and make the mutation conditional on the observed values in Mongo, including the original payload, so same-millisecond browser updates are detected. Return 409 on a race. Scope deletes identically. For inserts with uncertain delivery, see the client retry rules.

## Failure contract

A failed action returns a non-2xx status and an envelope of this form. The server returns the same code if invoked directly.

```json
{
  "success": false,
  "error": {
    "code": "ACTION_NOT_ELIGIBLE",
    "message": "Drawing on a whiteboard requires the browser editor.",
    "resource": "whiteboard",
    "action": "draw",
    "hint": "Open /admin/whiteboard."
  },
  "meta": { "apiVersion": 1, "requestId": "req-example" }
}
```

| HTTP            | Code                                                | CLI exit | Handling                                                                      |
| --------------- | --------------------------------------------------- | -------- | ----------------------------------------------------------------------------- |
| 400 / 413 / 422 | INVALID_INPUT / INPUT_TOO_LARGE / VALIDATION_FAILED | 2        | Include field paths and constraints. Omit submitted secret or private values. |
| 401             | INVALID_TOKEN                                       | 3        | Point to Settings and auth login.                                             |
| 403             | INSUFFICIENT_SCOPE / MODULE_DISABLED                | 4        | Name the required mode or the disabled module.                                |
| 404             | RESOURCE_UNKNOWN / ACTION_UNKNOWN                   | 2        | Show closest catalog names and discovery command.                             |
| 404             | RECORD_NOT_FOUND                                    | 5        | Same response for wrong module, missing parent or missing ID.                 |
| 409             | CONFLICT                                            | 6        | Refresh and review the current record before resubmitting.                    |
| 422             | MODULE_NOT_ELIGIBLE / ACTION_NOT_ELIGIBLE           | 7        | Give the domain-specific reason and browser path or supported alternative.    |
| 501             | ACTION_PLANNED                                      | 7        | Identify the planned delivery wave.                                           |
| 404 / 426       | CLI_DISABLED / INCOMPATIBLE_VERSION                 | 8        | Indicate server feature setting or required version.                          |
| 429 / 5xx       | RATE_LIMITED / SERVICE_UNAVAILABLE / INTERNAL_ERROR | 9        | Supply request ID and Retry-After when known.                                 |

Check known resource and known excluded actions before validating action-specific flags on the server. Unadvertised CRUD verbs on a known read-only resource are known unsupported actions. Reserve unknown-action for an unrecognized verb. Log operational exceptions server-side with sanitized diagnostics.
