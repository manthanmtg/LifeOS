# Browser device approval + file-credential fallback for keyring-less machines

Date: 2026-12-05
Status: Approved design
Scope: CLI login flow (`cli/src/lifeos/`), one new app page
(`src/app/admin/cli/link/`), credential storage in `auth.py`, docs, tests.
No wire/CLI-API changes.

## Goal

`lifeos auth login --browser` becomes true device approval: the browser
mints a fresh named token and hands it straight to the CLI over loopback.
The user never sees or copies the token, and on machines without a working
OS keyring the credential is stored in a permissions-restricted local file
instead of being printed in a shell command.

## Decisions

- **Device approval (replaces the paste form as primary).** The CLI starts
  the same one-shot loopback server, then opens
  `<server>/admin/cli/link?callback=<loopback-url>&name=<suggested>` in the
  browser. The admin page (existing admin session) shows an approval card —
  token name (prefilled, editable), mode, lifetime — and on **Approve**
  mints a token via the existing `POST /api/admin/cli-token` API and
  delivers the plaintext to the loopback callback with `fetch`.
- **File-credential fallback (contract revision, approved).** `CredentialStore`
  tries the OS keyring; on keyring failure it falls back to a
  `chmod 600` JSON file under the platformdirs config directory
  (`credentials.json`, keyed `profile@origin`). `auth status` reports
  `source: file`. Login prints where the credential was stored and how to
  remove it. This replaces the env-var guidance introduced in 1.3.0a3 —
  the token is never displayed again.
- **Loopback-only delivery (anti-exfiltration).** The approval page parses
  the `callback` parameter and refuses anything that is not
  `http://127.0.0.1:<port>/<path>` or `http://localhost:<port>/...` (IPv4
  loopback hosts only, http only, path required). The page displays the
  delivery target before approving.
- **CORS on the CLI's local server.** The approval page's origin is the
  app; the callback is loopback. The CLI's local server answers `OPTIONS`
  and adds `Access-Control-Allow-Origin: *` (harmless: loopback-only,
  one-time path, token receiver) so the page can confirm delivery.
- **Same machine requirement.** Loopback delivery requires browser and CLI
  on one machine (true for the user's cloud desktop). Documented.
- **Guardrails carried over:** one-time random path, 5-minute timeout,
  loopback bind, tokens never logged, page 404s after completion, the
  browser always gets an answer, token validated via `/session` before
  saving, plaintext never stored/logged server-side (digest-only, unchanged).

## Changes

| File                                                  | Action     | Change                                                                                         |
| ----------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------- |
| `cli/src/lifeos/filestore.py`                         | Create     | JSON credential file store (save/load/delete, 0600/0700 perms)                                 |
| `cli/src/lifeos/auth.py`                              | Modify     | `CredentialStore` keyring→file fallback; `source: "file"`; remove `StorageGuidanceError` usage |
| `cli/src/lifeos/errors.py`                            | Modify     | Drop `StorageGuidanceError` (replaced by the file fallback)                                    |
| `cli/src/lifeos/browser_login.py`                     | Modify     | Device-approval flow; receiver for `{token}` POSTs; status page; CORS; no token ever displayed |
| `cli/src/lifeos/main.py`                              | Modify     | Remove guidance printing block                                                                 |
| `src/app/admin/cli/link/page.tsx`                     | Create     | Approval page (client): validate callback, approval card, mint + deliver                       |
| `cli/tests/`                                          | Modify/Add | filestore, fallback resolution, device-flow e2e                                                |
| `src/components/settings/__tests__/`                  | —          | link page component tests                                                                      |
| docs: `cli/README.md`, `AGENTS.md`, `docs/cli-api.md` | Modify     | Contract revision + flow docs                                                                  |
| version + `public/cli/` artifacts                     | Modify     | Lockstep bump                                                                                  |

## Flows

**CLI (device approval):** start receiver → open approval URL → wait (5 min)
→ receive `{token}` POST → validate via `/session` → `CredentialStore.set`
(keyring, else file) → report where it was stored → exit 0.

**Browser (approval page):** parse+validate `callback` (loopback only) →
show card (name/mode/lifetime) → Approve → `POST /api/admin/cli-token` →
`fetch(callback, {method: POST, body: {token}})` → show delivered/failed.
On failure: error message only — never the token.

**Storage:** `CredentialStore.set` = keyring try → file fallback (0600);
`get` = keyring → file; `delete` = both. `resolve_credentials` picks up
file-stored tokens transparently; `LIFEOS_TOKEN` env still wins.

## Testing

- filestore: perms, round-trip, malformed file tolerated, delete.
- `CredentialStore` fallback: keyring raise → file saved; auth status
  source "file"; delete clears both layers.
- Device-flow e2e (cli): broken keyring + mock /session → approve POST to
  loopback → credential in file, token never in stdout/stderr.
- Approval page (component): non-loopback callback refused with no token
  request; approve mints named token and delivers; delivery failure shows
  error without token.
- Gates: pytest --cov-fail-under=90, ruff, pnpm check, release pin.

## Non-goals

- Cross-machine delivery (browser on a different host than the CLI).
- Encrypting the file store beyond filesystem permissions.
- Any change to the CLI data wire contract.
