# CLI device login (`lifeos auth login --device`)

Date: 2026-12-05
Status: Approved design
Scope: CLI login flow, server device-login lifecycle, approval page, routes,
docs, tests. Existing PAT/token-manager model unchanged.

## Goal

A browser-based login for machines where the browser and CLI are on
different hosts (cloud boxes): the CLI shows a short code, the admin
approves it inside LifeOS, and the CLI polls the server over HTTPS until
it receives its own named credential. No PAT pasting, no browser-to-
terminal connection, and the token is never displayed to anyone.

## Flow

1. CLI generates `deviceCode` (43-char secret, PAT-style) and a human
   `userCode` (6 chars, `XXX-XXX`, ambiguous characters excluded).
2. `POST /api/cli/v1/device/start {deviceCode, userCode}` registers a
   pending login (10-minute TTL). Server stores the deviceCode **as a
   SHA-256 digest** — same invariant as PATs.
3. CLI prints the verification URL + userCode (and opens the browser when
   one exists), then polls `POST /api/cli/v1/device/poll {deviceCode}`
   every ~3s until `approved` / `denied` / `expired` / local timeout.
4. Approval page `/admin/cli/device` (admin session): enter code (prefilled
   via `?code=`), card with name/mode/lifetime, **Approve** (mints a named
   token via `POST /api/admin/cli-token`, stores it **AES-256-GCM
   encrypted** in the device doc) or **Deny** (status → denied).
5. On `approved`, the poll response carries the plaintext token exactly
   once — the doc is marked consumed and the token removed. The CLI
   validates via `/session` and saves (keyring → file fallback).

## Key pieces

- `src/lib/secret-box.ts` (new): generalized AES-256-GCM helper; key chain
  `LIFEOS_SECRET_KEY` → `NOTIFICATION_ENCRYPTION_KEY` env → system config
  `notificationEncryptionKey`. `src/lib/notifications/crypto.ts` keeps its
  API (re-implemented over the shared helper).
- `src/lib/cli/device.ts` (new): startDeviceLogin / approveDeviceLogin /
  denyDeviceLogin / pollDeviceLogin; expiry + lazy cleanup; userCode
  uniqueness with collision retry at start.
- Routes: `/api/cli/v1/device/start` + `/device/poll` (public, authorized
  by the deviceCode digest; CLI-API prefix already bypasses cookie/CSRF in
  the proxy); `/api/admin/cli-device/approve|deny` (admin session; proxy
  prefix guard added).
- Approval page `/admin/cli/device` (client component; admin session via
  the standard /admin proxy).

## Security invariants

- deviceCode: digest-only storage, high entropy → polling is not
  brute-forceable; the short userCode is only entered by an authenticated
  admin.
- The minted token rests encrypted (AES-256-GCM) and only inside the
  10-minute window; delivered exactly once, then removed.
- Approval requires the admin session; CSRF same-origin applies (proxy).
- Tokens never logged anywhere; rollout logs unchanged.

## Files

| File                                                                                       | Action                                            |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| `src/lib/secret-box.ts`                                                                    | Create (generalized crypto)                       |
| `src/lib/notifications/crypto.ts`                                                          | Modify (delegate to secret-box)                   |
| `src/lib/cli/device.ts` + `__tests__/device.test.ts`                                       | Create                                            |
| `src/app/api/cli/v1/device/start/route.ts`, `.../poll/route.ts`                            | Create                                            |
| `src/app/api/admin/cli-device/approve/route.ts`, `.../deny/route.ts`                       | Create                                            |
| `src/app/admin/cli/device/page.tsx` + component tests                                      | Create                                            |
| `src/proxy.ts`                                                                             | Modify (prefix guard for `/api/admin/cli-device`) |
| `cli/src/lifeos/main.py` (parser), `cli/src/lifeos/device_login.py`                        | Create/Modify                                     |
| `cli/tests/test_device_login.py`                                                           | Create                                            |
| version bump + `public/cli/` artifacts + `cli/README.md` + `docs/cli-api.md` + `AGENTS.md` | Modify                                            |

## Testing

- Server (mock Mongo): start/poll/approve/deny lifecycle; expiry; one-time
  consumption; encrypted-at-rest round trip; userCode collision retry;
  cap-reached conflict surfaced to the page; route guards.
- CLI (pytest, mock transport): start → pending → approved → saved; denied;
  expired; local timeout; userCode formatting; headless guard; artifacts
  lockstep.
- Page component tests: wrong code, approve, deny, server conflict.

## Non-goals

- QR code entry, OAuth federation, non-admin approval.
- Changes to the PAT wire contract or token-manager storage model.
