# Implementing lifeoscli

> **Status (Dec 2026) — design document, partially superseded by the implementation.**
> The server alpha (waves A+B), the Python client, PAT lifecycle, discovery and
> the app-served install flow are shipped and tested. Read `docs/cli-api.md`
> (wire contract as implemented) and `cli/README.md` (usage) first; the repo's
> `AGENTS.md` documents the extension rules. Known deltas from this plan:
> `LIFEOS_CLI_ENABLED` is **on by default**, the wheel is **served by the app**
> (`public/cli/`) instead of GitHub releases — no installer service or external
> host — and expenses `export` / `settings-get` / `settings-update` shipped
> early. Expenses `import`/`import-preview`/`auto-post` and the wave C/D domain
> adapters remain future work exactly as sequenced below.

**Decision.** Ship one Python command, `lifeoscli`, against the existing Next.js server. The administrator creates one personal access token (PAT) in LifeOS Settings and uses it from a terminal or CI. Ship a complete Expenses ledger workflow first. The final release covers the eligible actions in every registered module, including modules with a mix of supported and browser-only operations.

The baseline is LifeOS commit `66e07c6`. Everything described as a CLI command, CLI endpoint or PAT below is proposed work. Start with these three contracts, in order.

1. [Server, authentication and wire protocol](server.md) specifies the credential lifecycle, route boundaries and response contracts.
2. [Python client and Expenses](client-and-expenses.md) specifies install, first login, input, output, failures and the first vertical slice.
3. [Module and action coverage](coverage.md) maps every registry slug to its data owner, eligible operations and exclusions.

The Harness design worth carrying over is discovery. A script can ask the installed server which verb applies to a resource, inspect its inputs, and tell a rejected operation from a failed write. Use one grammar, human-readable tables, explicit JSON and stable exits throughout. Python packaging and the existing single-admin identity determine the install and auth flow here. [Harness CLI announcement](https://www.harness.io/blog/announcing-harness-cli)

## Delivery sequence

| Work package                            | Requires                        | Implementation and acceptance gate                                                                                                                                                                                                                                                            |
| --------------------------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Freeze the protocol                  | Registry and schema inventory   | Add `src/lib/cli/catalog.ts`, DTOs, example request/response fixtures under `tests/fixtures/cli-v1/`, and a registry completeness test. Encode every module upfront, including planned and ineligible actions. Each available operation resolves to exactly one handler. No raw-path command. |
| 2. Introduce the credential             | 1                               | Implement token storage, Settings API and Settings panel per server contract. Add proxy routing and endpoint-level guards. Test with two independent server instances sharing the same disposable MongoDB. Rotation on one must invalidate the previous token on the other.                   |
| 3. Implement discovery and Expenses API | 1–2                             | Wire discovery, Expenses CRUD, defaults, pagination, preconditions and reason codes. Index the exact queries used. Compare records created in the browser and through the CLI API in both directions.                                                                                         |
| 4. Ship the Python alpha                | 1–3                             | Build the package, auth commands, discovery, output, typed Expenses flags and generic JSON input. Exercise the installed wheel against a running LifeOS instance. Milestone ends when a headless script can add, find, correct and delete an expense and observe each change in the web app.  |
| 5. Complete module coverage             | 4                               | Deliver the coverage table in waves B, C and D. Move actions from planned to available only in the same change that wires the service, catalog schema, CLI invocation and tests. Include the additional Expenses actions in wave C.                                                           |
| 6. Release and operate                  | 4 for alpha, 5 for full release | Add install and migration notes, compatibility tests, release artifacts and a troubleshooting section. Verify old clients can use unchanged actions after new rows are added. Full release requires zero planned actions from the table.                                                      |

## Validation and release checklist

- Add `src/lib/cli/__tests__/{token,catalog,dispatch,expenses}.test.ts` and tests next to the new routes. Keep existing proxy, auth, content, Settings and specialized route tests running. Use the repository's Vitest Mongo mock pattern for validation. Use real Mongo for concurrent writes, indexes, cursors and token rotation.
- In `cli/tests/`, separate parser/output, credential resolution, HTTP contract, Expenses workflow and installed-wheel smoke tests. Consume the same wire fixtures as Vitest. For each module test one real happy path per action family, failed validation, a disabled module, a known excluded action, stale edits and attempts to address another resource by ID. Run projection tests with populated private fields and actual attachment shapes.
- Extend `.github/workflows/test.yml` with Python unit/build checks and a cross-stack job. Start a fresh Mongo service and production Next server using disposable credentials. The default database in `src/lib/mongodb.ts` is named `lifeos`, so isolate by **Mongo instance**. Never point destructive fixtures at a developer's configured database. Wait for readiness, obtain the real browser session using the login route and same-origin checks, create the PAT, run the wheel, rotate and revoke, then tear down. Never echo credentials or retain auth responses as artifacts.
- Run `pnpm check`, the scoped formatter, Python checks from the client document and Playwright against Settings at desktop and mobile widths. Verify skeleton, keyboard focus, one-time reveal, stale tab, error and revoke states. Test both localhost and an HTTPS staging instance behind the deployment proxy with Authorization forwarding. Verify output with a pipe, an empty store, a stale server, and a server returning an HTML error.
- Deliver a tagged wheel and sdist as repository release artifacts first. Check package-index ownership before an optional public release. Build in CI from the tag, verify the wheel in an empty environment, record checksums, and document installation from the release URL in `cli/README.md`. No installer service is required.
- Deploy the additive server routes before publishing the matching wheel. Gate management and data routes with `LIFEOS_CLI_ENABLED=true` (off by default), hide the Settings panel when off, document the variable in `.env.local.example` and deployment instructions. A disabled deployment returns 404 with `CLI_DISABLED` on CLI routes. Log counts by action, result, duration and request ID for rollout diagnosis. Never log private record values, Authorization headers or token responses.
- To roll back, disable the feature on every instance and revert to the previous wheel/server pair. Preserve module records created by the CLI. Revoke the credential before re-enabling if compromise is suspected. Existing installations require only the additive token record and indexes. Document that application backups exclude PATs and that restoring a full Mongo snapshot can restore an old credential. Disable the CLI and revoke the restored token before reopening traffic.

## Product assumptions for implementation

LifeOS has one admin identity today. One active PAT means one per installation, shared by clients that copy it. Rotation invalidates all those copies. The Settings panel should say so. A read-only token mode is useful for reporting, so issuance offers read-only or read/write access with a fixed expiry. Multiple named tokens, per-person attribution and granular per-module grants would require a later identity design. This plan uses the existing admin module enablement as an additional server-side check.

A terminal action is eligible when it has a meaningful data or computation contract and the server can enforce the same domain rules as the app. Interactive editing gestures, credential administration and deployment-wide destructive operations have explicit reasons in discovery. Missing implementation alone gives an action the state `planned`. Registry coverage, capability completeness and end-to-end tests gate the full release.
