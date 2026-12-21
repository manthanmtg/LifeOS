# Portfolio CLI & TUI Polish Follow-Ups

Date: 2026-12-21
Module: `portfolio` (`portfolio_profile`)
Source: `prompts/cli_beautifier.md` (via `prompts/random_selector.md`)

## Findings Deferred (Python CLI/TUI)

This run completed the server-side `portfolio` CLI search and catalog polish (`src/lib/cli/adapters/portfolio.ts`, `src/lib/cli/catalog-extended.ts`, `docs/cli-api.md`), but deferred the Python client (`cli/`) edits below because this environment has no `pytest`, `ruff`, `pip`, `ensurepip`, or `build` tooling to run the Python test suite or rebuild `public/cli/lifeos-*.whl` in lockstep (Extension Rules 4 & 7).

1. **`cli/src/lifeos/render.py` (`_rich_table_cell`)**: Add `"available_for_hire"` to the boolean column set so `lifeos list portfolio` renders `Yes` (green) / `No` (dim) consistently with `DetailScreen` / `rich_cell` instead of raw `True` / `False`.
2. **`cli/src/lifeos/commands.py` (`RUN_FLAG_MAP`)**: Register `("portfolio", "initialize"): PORTFOLIO_FLAGS` so `lifeos run portfolio initialize` accepts typed flags (`--full-name`, `--hero-title`, `--sub-headline`, `--bio`, `--skill`, `--available-for-hire`) and displays them in `lifeos describe portfolio initialize`.
3. **`cli/src/lifeos/ui/screens/human.py`**:
   - Add `"sub_headline": "Sub-headline"` to `TABLE_HEADER_LABELS`.
   - In `record_hero()`, show an `Available for hire` badge when `available_for_hire` is `true`, plus `full_name` and skill/project counts in the metadata line for `portfolio` / `portfolio_profile`.
   - In `resource_summary()`, add a `portfolio` breakdown (availability / skill count).
4. **`cli/src/lifeos/fuzzy.py`**: Add natural-language fuzzy templates for `lifeos list portfolio --filter available_for_hire true`, `lifeos list portfolio --filter search "<TEXT>"`, `lifeos run portfolio initialize --hero-title "<TEXT>"`, and `lifeos update portfolio <ID> --version <VERSION> --hero-title "<TEXT>"` (all strictly matching catalog verbs/actions).

## Proposed Next Step

In an environment with `cli/.venv` (Python 3.11+, `pytest`, `ruff`, `build`), apply items 1–4, add focused tests in `cli/tests/`, bump `cli/pyproject.toml`, `cli/src/lifeos/__init__.py`, and `src/lib/cli/release.ts`, rebuild `public/cli/`, and run the Python CLI/TUI test suite.
