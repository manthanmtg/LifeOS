# CLI Token Manager — named, multiple personal access tokens

Date: 2026-12-05
Status: Approved design (pending implementation plan)
Scope: server token lifecycle (`src/lib/cli/token.ts`, routes, middleware),
Settings UI (`src/components/settings/CliAccessSettings.tsx`), a small
additive CLI client touch, docs, and tests.

## Goal

Replace the single-token CLI credential model with a **token manager**:
multiple _named_ personal access tokens that can be created, rotated,
revoked, and deleted from Settings → CLI. Naming lets the admin tell which
cron job or terminal a token belongs to.

## Current State

- One singleton credential: Mongo `cli_credentials`, fixed `_id: "admin"`,
  SHA-256 digest-only storage, one-time plaintext reveal, generation-based
  optimistic concurrency (`issueCliToken`/`revokeCliToken`).
- `verifyCliBearer` matches by digest through a unique sparse index.
- `/api/admin/cli-token` (GET metadata / POST issue / DELETE-by-body revoke)
  guarded by admin JWT + CSRF in `src/proxy.ts` (exact path match).
- Settings panel (`CliAccessSettings.tsx`) shows zero-or-one token.
- CLI `lifeos auth status` supports multiple local _profiles_, but the
  server only ever accepts one token, so profiles are unused.

## Key Decisions

- **Approach 1 — multi-doc `cli_credentials`, per-token ids.** One doc per
  token; `verifyCliBearer` stays O(1) on the digest index; lazy, race-safe
  migration of the legacy singleton into a token named `default`.
  (Separate collection was rejected for breaking the existing credential on
  deploy; embedded array rejected for update races and loss of the unique
  digest index.)
- **Per-token attributes:** name + mode (read/write) + lifetime (30/90).
  No per-module scoping (explicit non-goal).
- **Revoke vs delete:** revoke kills the token and keeps the row as audit;
  delete removes the row and is refused while the token is active.
- **Cap:** 10 docs total (active + expired + revoked). Creating an 11th
  fails with "delete a token first".
- **Naming:** trimmed, 1–64 chars, uniqueness case-insensitive via a
  `nameKey` unique index.
- **Compatibility names:** the wire keeps `generationId` (now equal to the
  per-token `_id`); internal code may call it `tokenId`.

## Proposed Design

### Server core (`src/lib/cli/token.ts`)

Doc shape:

```
{
  _id: tokenId (uuid),
  name: string,
  nameKey: string,          // lower-cased name, unique index
  digest: string | null,    // SHA-256 of the full prefixed token
  mode: "read" | "write",
  createdAt, expiresAt, revokedAt | null, lastUsedAt | null
}
```

Operations:

- `createCliToken({name, mode, lifetimeDays})` → one-time plaintext.
  Conflicts: duplicate name (case-insensitive), cap reached.
- `rotateCliToken(tokenId)` → new secret, same name/mode, fresh expiry;
  conditional on tokenId; stale id → conflict with current metadata.
- `revokeCliToken(tokenId)` → `digest: null`, `revokedAt`; idempotent for
  already-revoked/expired ids; unknown id → not-found error.
- `deleteCliToken(tokenId)` → removes the row; refused while state is
  `active` (must revoke first).
- `listCliTokenMetadata()` → all rows ordered active → expired → revoked.
- `ensureCliTokenIndexes()` → digest unique sparse (existing) + nameKey
  unique.
- **Lazy migration:** on first list/read, the `_id: "admin"` doc without a
  `name` is atomically annotated (`name: "default"`, `nameKey: "default"`)
  via a conditional `findOneAndUpdate` — idempotent and race-safe.
  `verifyCliBearer` needs no migration: it matches by digest.

Invariants preserved: digest-only storage, one-time reveal, plaintext never
stored/logged/echoed, constant-time digest compare, read-from-primary so
revocation is immediate, throttled `lastUsedAt` per token (conditional on
`_id`).

### API routes (admin JWT + CSRF, `no-store`)

| Route                                        | Behavior                                                                                |
| -------------------------------------------- | --------------------------------------------------------------------------------------- |
| `GET /api/admin/cli-token`                   | `{tokens: [{tokenId, name, state, mode, createdAt, expiresAt, revokedAt, lastUsedAt}]}` |
| `POST /api/admin/cli-token`                  | Create `{name, mode, lifetimeDays}`; conflict on duplicate name / cap                   |
| `POST /api/admin/cli-token/[tokenId]/rotate` | Rotate; conflict on stale tokenId                                                       |
| `POST /api/admin/cli-token/[tokenId]/revoke` | Revoke, keep row; idempotent                                                            |
| `DELETE /api/admin/cli-token/[tokenId]`      | Remove row; refused while active                                                        |

`src/proxy.ts` extends its exact-path guard to the `/api/admin/cli-token`
prefix so all subroutes are auth/CSRF-checked identically.

### Settings UI — Token manager (`CliAccessSettings.tsx`)

- Token table: name, status pill (active/expired/revoked), mode, created,
  expires, last used; skeleton while loading; zero state for no tokens.
- Row actions: active → rotate (confirm) + revoke (confirm);
  expired/revoked → delete (confirm). Server enforces the same rules.
- Create form: name + mode toggle + lifetime select; inline server errors
  (duplicate name, cap reached).
- Reveal-once modal per creation: shown exactly once, copy button, cleared
  on dismiss/unmount, never persisted (localStorage/URL/logs).
- Install/update help modal and version info unchanged.
- All fetches `no-store`; skeleton components from the shared library.

### CLI touch (same change, per the artifact-lockstep rule)

- `/session` response gains additive `tokenName`.
- `lifeos auth status` gains a `token` column (plain + JSON output).
- Client version bump + refreshed `public/cli/` artifacts +
  `cli/README.md` / `docs/cli-api.md` updates in the same PR.

## Files To Change

| File                                                                                         | Action     | Change                                                             |
| -------------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------ |
| `src/lib/cli/token.ts`                                                                       | Modify     | Multi-token docs, create/rotate/revoke/delete/list, lazy migration |
| `src/app/api/admin/cli-token/route.ts`                                                       | Modify     | GET list / POST create                                             |
| `src/app/api/admin/cli-token/[tokenId]/rotate/route.ts`                                      | Create     | Rotate                                                             |
| `src/app/api/admin/cli-token/[tokenId]/revoke/route.ts`                                      | Create     | Revoke                                                             |
| `src/app/api/admin/cli-token/[tokenId]/route.ts`                                             | Create     | DELETE row                                                         |
| `src/lib/cli/dispatch.ts`                                                                    | Modify     | Session payload `tokenName`; log `tokenName`                       |
| `src/app/api/cli/v1/session/route.ts`                                                        | Modify     | Return `tokenName`                                                 |
| `src/proxy.ts`                                                                               | Modify     | Prefix guard for `/api/admin/cli-token/*`                          |
| `src/components/settings/CliAccessSettings.tsx`                                              | Modify     | Token manager UI                                                   |
| `src/lib/cli/__tests__/`                                                                     | Modify/Add | token, dispatch, route, migration tests                            |
| `cli/src/lifeos/commands.py`                                                                 | Modify     | `auth status` token column                                         |
| `cli/tests/`                                                                                 | Modify     | session fixture `tokenName`; auth status assertions                |
| `cli/pyproject.toml`, `cli/src/lifeos/__init__.py`, `src/lib/cli/release.ts`, `public/cli/*` | Modify     | Version bump + refreshed artifacts                                 |
| `cli/README.md`, `docs/cli-api.md`, `AGENTS.md`                                              | Modify     | Token manager docs                                                 |

## Testing

- Server (mock Mongo): full lifecycle; name uniqueness (case-insensitive);
  cap; lazy migration idempotency + concurrency; verify across two active
  tokens; revoked-token rejection; per-token `lastUsedAt` throttle;
  dispatch with a second token; `logCliAccess` carries `tokenName`.
- Routes: admin guard on every subroute; CSRF origin checks.
- Client (pytest): `auth status` shows the token name; unknown-field
  tolerance for older servers.
- Gates: `pnpm check` (web), `pytest --cov-fail-under=90` + ruff (cli),
  release-artifact pinning test.

## Edge Cases

- Duplicate name (case-insensitive) → conflict with clear message.
- Cap reached → create refused with "delete a token first".
- Delete of an active token → refused (revoke first).
- Revoke of an unknown id → not-found; of a revoked/expired id → idempotent.
- Rotating with a stale tokenId (another tab rotated first) → conflict.
- Legacy doc migration under concurrent first reads → single winner via
  conditional update; losers proceed.
- Expired tokens: state computed at read; deletable; never verify.
- Zero tokens → UI zero state; CLI sees 401 like today.

## Non-Goals

- Per-module scoping, editable expiry, token sharing, audit-log pages.
- Any change to the CLI grammar, eligibility rules, or dispatcher guards.

## Rollout & Rollback

- Lazy migration at first read; no manual steps or downtime.
- Old server + migrated data: `_id: "admin"` still resolves; extra tokens
  ignored — safe rollback path. New server + old data: migrates on demand.
- Rollback = redeploy the previous server commit; newer tokens sit unused
  until re-upgrade.
