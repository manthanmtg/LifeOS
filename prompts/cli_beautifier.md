---
id: cli-beautifier
title: CLI & TUI Beautifier Prompt
category: feature-quality
enabled: true
autonomousSafe: true
---

# CLI & TUI Beautifier Prompt

## Objective

Audit and polish **one module's** LifeOS CLI (`lifeos`) and Textual TUI (`lifeos tui`) experience so it strictly complies with the repository's CLI design contract and feels clean, legible, and human-friendly in interactive terminals — while keeping `--format json` and piped output byte-identical for scripts and agents.

## Setup

1. Read `prompts/README.md` and `AGENTS.md` ("CLI (lifeos)" section), `docs/cli-api.md`, and `cli/README.md`.
2. Check `git status --short` before making any edits.
3. Determine the target module:
   - If the user named a module slug or CLI resource, audit that module.
   - Otherwise, pick one registered module at random from `src/registry.ts`:

```bash
node -e 'const fs=require("fs"); const s=fs.readFileSync("src/registry.ts","utf8"); const keys=[...s.matchAll(/^\s*(?:"([a-z0-9-]+)"|([a-z0-9-]+)):\s*\{/gm)].map(m=>m[1]||m[2]).filter(Boolean); console.log(keys[Math.floor(Math.random()*keys.length)]);'
```

## 1. Audit Everything for the Target Module

Inspect all server and client CLI surfaces touching the module:

- **Server contract**: `src/registry.ts`, `src/lib/schemas.ts`, `src/lib/cli/catalog.ts`, `src/lib/cli/catalog-extended.ts`, `src/lib/cli/dispatch.ts`, `src/lib/cli/adapters/*`, `src/lib/cli/release.ts`, and `src/lib/cli/__tests__/*`.
- **Python CLI & TUI**: `cli/src/lifeos/commands.py`, `cli/src/lifeos/render.py`, `cli/src/lifeos/fuzzy.py`, `cli/src/lifeos/ui/screens/dashboard.py`, `cli/src/lifeos/ui/screens/records.py`, `cli/src/lifeos/ui/screens/detail.py`, `cli/src/lifeos/ui/screens/form.py`, `cli/src/lifeos/ui/screens/human.py`, and `cli/tests/*`.
- **Docs**: `cli/README.md` and `docs/cli-api.md`.

## 2. Check CLI Contract Conditions

Verify every rule from `AGENTS.md` ("CLI (lifeos)") and Extension Rules 1–8:

1. **Single grammar & auth**: Every operation uses `lifeos <verb> <noun> [identifier] [flags]` (`list`, `get`, `create`, `update`, `delete`, `run`). Never add a second binary, parallel flag style, or separate auth flow.
2. **Self-describing catalog parity**:
   - Module (and any child resources) exists in `src/lib/cli/catalog.ts` (directly or via `src/lib/cli/catalog-extended.ts`) with `owner` matching `src/registry.ts`.
   - `available` actions resolve to handlers in `src/lib/cli/dispatch.ts` and expose accurate Zod-derived `inputSchema`, declared `filters`, `tableColumns`, `requiresVersion`, and `examples`.
   - `planned` actions carry concrete `reason` and `wave`; `ineligible` actions carry concrete `reason` and browser `uiHint`.
3. **Concurrency & guardrails**:
   - Mutating/destructive actions (`update`, `delete`, state transitions) enforce observed `version` tokens (`recordVersion` / `subdocumentVersion`) and use `stripUndefinedDeep` to prevent spurious round-trip conflicts.
   - All requests pass through the guarded dispatcher; no record values, tokens, or `Authorization` headers are logged or echoed.
4. **Machine contract stability**:
   - `--format json` stdout envelopes, stderr error envelopes, exit codes (`0`, `2–9`, `130`), and `meta.nextCursor` pagination remain intact.

## 3. Check TUI & Human Presentation

Evaluate how the module looks and behaves for a human user in `lifeos` and `lifeos tui`:

1. **Readable list tables (`tableColumns` in `catalog.ts` / `catalog-extended.ts`, `RecordsScreen`, `render.py`)**:
   - Replace generic `["id", "updated_at", "payload"]` fallbacks on `available` modules with curated domain columns (`payload.title`, `payload.status`, `payload.category`, amounts/currencies, dates, etc.) so tables are immediately scannable.
   - Ensure nested or snake_case fields humanize cleanly via `human_label()`, dates format via `human_date()`, booleans render as `Yes`/`No`, and long/binary fields never dump raw JSON or base64 blobs.
2. **Rich detail & summary presentation (`DetailScreen`, `RecordsScreen`, `human.py`)**:
   - Verify record titles, detail field rows, status labels (colored via `render.STATUS_STYLE` while always preserving text labels), and optional summary headers/hero blocks make sense to a human at a glance.
3. **Ergonomic input & forms (`commands.py` `RESOURCE_FLAG_MAP`, `form.py` `FormScreen`)**:
   - Check whether an `available` module's common fields benefit from typed CLI flags in `RESOURCE_FLAG_MAP` (which also upgrades `FormScreen` from a raw JSON textarea to labeled fields with hints and unchanged-field diffing).
   - Ensure `missing_input_error` surfaces clear required/optional flags and copy-pasteable examples.
4. **Fuzzy discovery (`fuzzy.py`)**:
   - Check `COMMANDS` in `cli/src/lifeos/fuzzy.py` for natural-language templates covering the module's key `available` commands (strictly using catalog verbs/actions per Extension Rule 8).
5. **Documentation alignment**:
   - Ensure `cli/README.md` and `docs/cli-api.md` accurately describe the module's resources, filters, flags, and named actions.

## 4. Fix Targeted Gaps

- Pick the **highest-impact, self-contained improvement(s)** found in Steps 2–3 for this module (do not rewrite unrelated modules).
- Keep business rules and persistence on the TypeScript server; keep presentation helpers in `cli/src/lifeos/` without altering JSON envelopes or piped plain-text output.
- **Version & wheel lockstep**: Whenever any file under `cli/` changes (grammar, flags, TUI, `fuzzy.py`, etc.), bump the version together in `cli/pyproject.toml`, `cli/src/lifeos/__init__.py`, and `src/lib/cli/release.ts`, update `cli/README.md` / `docs/cli-api.md` if behavior changed, and rebuild `public/cli/` (use `.venv/bin/python` if a local `cli/.venv` exists; if `build`, `pytest`, or `ruff` is unavailable, leave `cli/` and `public/cli/` untouched and log deferred Python follow-ups in `issues_to_look/`):

```bash
cd cli && rm -rf dist && python -m build && rm -f ../public/cli/lifeos-* && cp dist/* ../public/cli/
```

## No-Op Protocol

Before editing, ask:

1. Are the module's CLI contract, `tableColumns`, TUI presentation, typed flags/forms, fuzzy templates, and docs already clean and compliant?
2. Would fixing a gap require major architectural changes across unrelated modules?

If yes, **do not force unnecessary edits**. Log any non-trivial findings in `issues_to_look/YYYY-MM-DD_<module>-cli.md` (if not already logged) and stop.

## Verification

1. **Server CLI & full CI tests**:
   - Run `NODE_ENV=test pnpm vitest run src/lib/cli`
   - Format the files you edited (e.g., `npx prettier --write <edited-files>`) instead of full-repo `pnpm format`, then run `pnpm check` (`lint`, `typecheck`, `build`, `test`)
2. **Python CLI & TUI tests** (whenever `cli/` or `public/cli/` was modified; use `.venv/bin/python` if `cli/.venv` exists):
   - Run `cd cli && TERM=xterm-256color python -m pytest --cov=lifeos --cov-fail-under=90 && python -m ruff check .`
3. **Add/update tests**:
   - Cover any new adapter behavior, filters, typed flags, fuzzy entries, or TUI screens in `src/lib/cli/__tests__/` and `cli/tests/`.

## Commit

- Use a concise, lowercase commit message (e.g., `feat(cli): polish <module> cli contract and tui views`).
- Keep any `prompts/prompts_metadata.json` updates in sync when executed via `prompts/random_selector.md`.

## Issue Cleanup

If an issue from `issues_to_look/` is resolved (or already resolved), move it to `issues_to_look/resolved/`.
