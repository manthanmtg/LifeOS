# Compass CLI & TUI Human-Rendering Polish

- **Date:** 2026-12-20
- **Source:** `prompts/cli_beautifier.md` (target module: `compass`)
- **Status:** Resolved (fixed in `cli/src/lifeos/ui/screens/human.py`, covered by `cli/tests/test_compass.py`, released as CLI `1.19.1`)

## Findings in `cli/src/lifeos/ui/screens/human.py`

1. **`TABLE_HEADER_LABELS`** is missing `"category_tags": "Tags"`, so Compass tag fields label as `"Category tags"` instead of `"Tags"`.
2. **`record_hero()`** surfaces `due_date` (`Due ...`) and `completed_at`, but does not show `target_date` (`Target ...`) or checklist progress (e.g. `2/4 done`) for Compass tasks.
3. **`_entry_summary()`** does not include `"text"` in its lead-field tuple (`("name", "title", "label", "description", "summary", "name_snapshot", "type")`) and only humanizes date keys matching `startswith("date")`/`endswith("_date")` rather than `is_dateish_key(key)`. As a result:
   - Compass `checklist` items lead with `Completed: Yes` instead of the item `text` (and drop `text` >= 60 chars).
   - Compass `comments` render `created_at` as a raw ISO timestamp and drop comment `text` >= 60 chars.

## Why Deferred

This workspace environment has only bare `/usr/bin/python3` (no `pip`, `build`, `pytest`, `ruff`, `textual`, or `rich`), so editing `cli/` would violate `AGENTS.md` Extension Rules 4 and 7 (version bump + rebuilt `public/cli/` wheel/sdist + passing `pytest` and `ruff`). Re-run this polish in an environment with Python CLI dev tooling installed, bump `cli/pyproject.toml`, `cli/src/lifeos/__init__.py`, and `src/lib/cli/release.ts`, rebuild `public/cli/`, and add focused tests in `cli/tests/test_compass.py`.
