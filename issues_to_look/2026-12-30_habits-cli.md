# Habits CLI & TUI Polish Follow-Ups

Date: 2026-12-30
Module: `habits` (`habit`)
Source: `prompts/cli_beautifier.md` (via `prompts/random_selector.md`)

## Findings Deferred (Python CLI/TUI)

This run added server-side `frequency` and `search` list filters for `habits` (`src/lib/cli/adapters/habits.ts`, `src/lib/cli/catalog.ts`, `docs/cli-api.md`), but deferred updates under `cli/` because this environment has no `pytest`, `ruff`, or `build` tooling to test Python changes or rebuild `public/cli/lifeos-*.whl` in lockstep (Extension Rules 4 & 7).

1. **`cli/src/lifeos/fuzzy.py`**: Add natural-language templates for `lifeos list habits --filter frequency <FREQUENCY>` and `lifeos list habits --filter search "<TEXT>"` (strictly matching catalog verbs/filters).
2. **`cli/README.md`**: Document the new `habits` `list` filters (`frequency` in `daily`/`weekly`, `search` across name and description) alongside the existing `habits` section.

## Proposed Next Step

In an environment with `cli/.venv` (Python 3.11+, `pytest`, `ruff`, `build`), apply items 1–2, add focused tests in `cli/tests/`, bump `cli/pyproject.toml`, `cli/src/lifeos/__init__.py`, and `src/lib/cli/release.ts`, rebuild `public/cli/`, and run the Python CLI/TUI test suite.
