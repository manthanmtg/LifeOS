# LifeOS CLI — Textual TUI + Rich Output Polish

Date: 2026-12-05
Status: Approved design (pending implementation plan)
Scope: `cli/` Python client only. No server changes, no wire-format changes.

## Goal

Upgrade the LifeOS Python CLI (`cli/`, package `lifeos`) from a functional but
visually flat argparse client into a polished two-face client:

1. **`lifeos tui`** — a full-screen interactive Textual app: dashboard, module
   navigator, record tables, detail views, and create/edit/delete forms.
2. **Beautiful classic commands** — the existing grammar keeps byte-compatible
   behavior when piped or run with `--format json`, but renders themed Rich
   tables, spinners, and color when attached to a terminal.

Both faces share one server layer (`CliHttpClient`, capabilities/catalog
parsing, error types). The TUI never invents a second API path.

## Constraints (from repo contract, AGENTS.md)

- One binary, one grammar, one auth flow. The TUI is an **addition**, never a
  replacement for the scriptable interface. `lifeos tui` is the only TUI
  entrypoint — bare `lifeos` keeps classic behavior (agents and scripts parse it).
- Stable output contracts: JSON success to stdout, error envelope to stderr,
  deterministic exit codes (0, 2–9, 130) — unchanged in every mode.
- The wheel ships inside the app (`public/cli/`); any client change requires,
  in the same PR: client version bump, refreshed `public/cli/` artifacts, and
  matching `cli/README.md` + `docs/cli-api.md` updates.
- Fuzzy stays human-only and grammar-only (extension rule 8).
- Never log or echo record values, Authorization headers, or token responses.

## Key Decisions

- **Approach 1 — shared engine, two faces.** The TUI and classic commands call
  the same server layer; no shelling out to commands and parsing printed output,
  no independent fetch logic.
- **Dependencies:** `textual` + `rich` become hard dependencies of the wheel
  (`pip install lifeos[tui]` was considered and rejected — `update-self` stays
  a one-step flow and the TUI always works). Wheel grows by a few MB; accepted.
- **Explicit TUI entrypoint.** `lifeos tui` only. No tty-default autolaunch.
- **tty-adaptive rendering:** Rich output renders only when
  `sys.stdout.isatty()`; piped output keeps today's plain text byte-for-byte;
  `--format json` is never touched by Rich.

## Current State

- `cli/src/lifeos/` (~2,700 lines): `main.py` (argparse grammar + hints),
  `commands.py` (verb handlers), `output.py` (plain/JSON emitters),
  `fuzzy.py` (hand-rolled interactive finder), `http.py`, `auth.py`,
  `config.py`, `errors.py`, `update.py`.
- Output is plain text tables + JSON envelopes. No color, no spinners,
  no theming.
- Tests: pytest under `cli/tests/`; ruff lint; release test pins client
  version to `pyproject.toml` and committed `public/cli/` artifacts.

## Proposed Design

### Package layout

```
cli/src/lifeos/
  main.py        # + `tui` subcommand
  render.py      # NEW: Rich renderers for classic commands (tty-aware)
  ui/            # NEW: Textual app
    app.py       # LifeosApp — top-level App, screen stack, theme
    theme.py     # colors, keybinding constants, shared styles
    context.py   # AppContext: client + profile info, built in main.py
    screens/
      dashboard.py   # module grid
      records.py     # record table for one module
      detail.py      # one record, key/value view
      form.py        # create/edit form generated from describe schema
    widgets/
      statusbar.py, modcard.py, …
  fuzzy.py       # rebuilt on Textual widgets (same behavior, better looks)
```

### TUI screens & keybindings

1. **Dashboard** — grid of module cards: name, CLI status
   (available / planned / ineligible with the server's reason), and record
   counts only from the capabilities/modules listing itself — never one extra
   network fetch per module. Keys: `↑↓←→ / j k` move, `Enter` → records,
   `r` refresh, `a` auth status, `?` key help, `q` quit.
2. **Records** — `DataTable` whose columns come from `describe <resource>`;
   live search box filters loaded rows; `f` opens the filter bar (maps to the
   same `--filter KEY VALUE` pairs the grammar accepts); `n` loads the next
   page via the server's keyset `nextCursor`; `Enter` → detail;
   `Ctrl+P` command palette listing the module's `run` actions from
   capabilities.
3. **Detail** — key/value view; `e` edit, `d` delete, `Esc` back.
4. **Create/Edit form** — fields generated from the action's input schema as
   exposed by `describe` (no hardcoded fields); update forms carry the
   observed `version` automatically; server validation errors render inline
   under the offending field.
5. **Delete** — modal showing the record; requires typing a confirmation;
   sends the observed `version` (the `--version` semantics of today). Nothing
   deletes without it.

### Fuzzy finder

Same interaction contract: type a fuzzy query, Tab fills the grammar line with
`<PLACEHOLDER>`s, Tab cycles next-best matches, Enter runs, Esc quits without
running. Rebuilt on Textual widgets with the shared theme. Entries still
surface only catalog verbs/actions — never a second machine-callable grammar.

### Classic output polish (`render.py`)

- Rich themed tables (module status, record lists), spinners on network calls,
  syntax-highlighted JSON on demand, colored status/success/error text.
- Activation rule: Rich rendering only when `sys.stdout.isatty()`. Piped output
  keeps today's exact plain-text bytes (golden tests enforce this).
- `--format json` untouched in both modes: envelope shape, stdout/stderr
  split, and exit codes unchanged.
- Column content and pagination hints ("more: --cursor …") preserved so
  scripts that read the piped plain format see zero drift.

### Data flow

- `main.py` builds an `AppContext` (client + profile info) once; both faces
  consume it. The TUI never talks to HTTP directly and never renders raw
  responses — screens go through the same parsing helpers `commands.py` uses.
- Record columns and form fields derive from `describe` action descriptors at
  runtime, so server-side catalog changes update the TUI without a client
  release.
- Mutations produce the same request bodies the classic `cmd_mutate` builds
  (tested — see below).

### Error handling

- Server errors (envelope code/message/hint) → Textual toast in the TUI;
  validation errors render inline under the offending field. Classic commands
  keep current stderr behavior.
- Transport failures → persistent offline banner in the status bar + `r` to
  retry. No silent failures.
- Expired/revoked token → dedicated "token rejected — run `lifeos auth login`"
  screen, not a raw 401 dump. No secret material ever enters UI state.
- `Ctrl+C` / `Esc` unwind cleanly; no error path swallows and exits 0.
- TUI failures never change classic-command exit codes.

### Testing (coverage bar: >90%)

- **Textual pilot end-to-end tests** (`run_test()` harness, no extra
  dependency) against a fake HTTP client matching the existing test doubles:
  launch → dashboard → open module → paginate → open record → edit → submit
  (assert request body equals what `cmd_mutate` sends) → delete with version
  confirmation → error-toast path → offline-banner path → token-rejected
  screen.
- **Golden plain-output tests**: piped (non-tty) classic output must remain
  byte-identical to today for every command (machine-contract regression
  guard).
- **Render tests**: tty-mode Rich output for modules/list/get/status surfaces.
- **Fuzzy tests**: rebuilt finder keeps the current behavioral suite passing
  (grammar-only entries, Tab/Enter/Esc semantics).
- Overall `pytest` coverage across `cli/src/lifeos` must exceed **90%**
  (enforced via `pytest --cov` in the dev workflow); existing tests keep
  passing; `ruff` clean.
- E2E against a disposable Mongo database per AGENTS.md when exercising the
  real server; developer's configured DB never used.

## Files To Change

| File                           | Action     | Change                                                                     |
| ------------------------------ | ---------- | -------------------------------------------------------------------------- |
| `cli/pyproject.toml`           | Modify     | Add `textual`, `rich` deps; version `1.0.0a8 → 1.1.0a1`                    |
| `cli/src/lifeos/main.py`       | Modify     | Add `tui` subcommand; build `AppContext`                                   |
| `cli/src/lifeos/render.py`     | Create     | tty-aware Rich renderers for classic commands                              |
| `cli/src/lifeos/output.py`     | Modify     | Route table/status rendering through `render.py` when tty                  |
| `cli/src/lifeos/ui/` (new pkg) | Create     | `app.py`, `theme.py`, `context.py`, `screens/*`, `widgets/*`               |
| `cli/src/lifeos/fuzzy.py`      | Modify     | Rebuild on Textual widgets; behavior unchanged                             |
| `cli/src/lifeos/commands.py`   | Modify     | Minimal: expose reusable parsing helpers for the TUI                       |
| `cli/tests/`                   | Modify/Add | Pilot E2E suites, golden piped-output tests, render tests, coverage config |
| `public/cli/`                  | Modify     | Refreshed wheel + sdist artifacts                                          |
| `cli/README.md`                | Modify     | "Interactive TUI" section, keybindings, screenshots                        |
| `docs/cli-api.md`              | Modify     | Note table output is tty-adaptive; JSON contract unchanged                 |
| `AGENTS.md`                    | Modify     | File-map additions (`render.py`, `ui/`)                                    |

## Implementation Phases (summary — detailed plan follows separately)

1. **Phase 1 — Foundations:** deps, version bump, `AppContext`, `theme.py`,
   `render.py` with tty detection + golden tests for unchanged piped bytes.
2. **Phase 2 — Classic polish:** route classic table/status output through
   Rich on tty; spinners; keep JSON untouched.
3. **Phase 3 — TUI core:** LifeosApp, dashboard, records table (search,
   filters, pagination), detail view.
4. **Phase 4 — Mutations:** create/edit forms from describe schemas, delete
   modal with version confirmation, inline validation errors.
5. **Phase 5 — Fuzzy + release:** rebuild fuzzy on Textual, refresh
   `public/cli/` artifacts, docs, coverage report >90%.

## Edge Cases & Gotchas

- Piped output byte-compat: any accidental Rich markup in non-tty mode breaks
  scripts — golden tests cover every command.
- Very wide tables on narrow terminals: Rich `table.width` handling; TUI
  DataTable scrolls both axes.
- `describe` schemas may evolve server-side: forms must tolerate unknown
  fields (same "unknown server fields tolerated" rule as JSON clients).
- Wheel size: few MB growth; `update-self` download time acceptable; SHA-256
  verification flow unchanged.
- Headless environments (`lifeos tui` without a tty): print a short error with
  exit code 2 and a hint, like other interactive-only paths.
- Theme must not rely on colors alone for status (availability/rejection) —
  include text labels for accessibility.

## Non-Goals

- No server changes; no new endpoints; no capabilities schema change.
- No new machine-callable grammar surface; `--format json` and exit codes
  untouched.
- No mouse-only interactions; full keyboard operability.
- No autolaunch of the TUI on bare `lifeos`.
- No separate TUI binary or second auth flow.

## Risks & Mitigations

- **Wheel/artifact drift:** release test fails unless artifacts, version, and
  docs land together — follow extension rule 7 mechanically.
- **Textual API churn:** pin `textual` version range in `pyproject.toml`;
  pilot tests catch breakage early.
- **Coverage shortfall:** the >90% gate is part of the dev workflow
  (`pytest --cov`); run per phase, not only at the end.

## Rollout & Rollback

- Versioned wheel via `update-self`; old versions keep working against the
  unchanged wire contract. Rollback = reinstall previous artifact; no server
  or data migration involved.
