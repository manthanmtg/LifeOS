# Warranty CLI & TUI Polish Follow-Ups

Date: 2026-12-30
Module: `warranty` (`warranty_item`)
Source: `prompts/cli_beautifier.md` (via `prompts/random_selector.md`)

## Findings Deferred (Python CLI/TUI)

This run fixed `WarrantyUpdateInputSchema` in `src/lib/cli/adapters/warranty.ts` so partial updates no longer silently overwrite omitted fields with Zod v4 defaults or accept `{}`. Follow-ups under `cli/` were deferred because this environment has no `pytest`, `ruff`, or `build` tooling to test Python changes or rebuild `public/cli/lifeos-*.whl` in lockstep (Extension Rules 4 & 7).

1. **`cli/src/lifeos/fuzzy.py`**: Add a natural-language template for the declared `ownership` enum filter (`lifeos list warranty --filter ownership <OWNERSHIP>` for `owned`/`sold`/`retired`).
2. **`cli/src/lifeos/fuzzy.py`**: Separate the `"retire warranty"` synonym from `lifeos run warranty archive <ID> --version <VERSION>`, since `ownership_status` has a distinct `retired` value (`lifeos update warranty <ID> --version <VERSION> --ownership retired`).

## Proposed Next Step

In an environment with `cli/.venv` (Python 3.11+, `pytest`, `ruff`, `build`), apply items 1–2, add focused tests in `cli/tests/`, bump `cli/pyproject.toml`, `cli/src/lifeos/__init__.py`, and `src/lib/cli/release.ts`, rebuild `public/cli/`, and run the Python CLI/TUI test suite.
