# Whiteboard CLI typed visibility flag follow-up

During a `cli_beautifier.md` audit of `whiteboard`:

- `cli/src/lifeos/commands.py` defines `RUN_FLAG_MAP` entries for `("blog", "set-visibility")` (`--public` boolean) and `("slides", "set-visibility")` (`--visibility` string), but not for `("whiteboard", "set-visibility")`, so callers must pass `--input visibility.json` with `{"is_public": true|false}` instead of a typed flag.
- Updating `cli/src/lifeos/commands.py`, `cli/src/lifeos/fuzzy.py`, `cli/README.md`, `docs/cli-api.md`, and `src/lib/cli/catalog.ts` examples to add a typed `--public` (mapping to `is_public`) flag would align whiteboard with blog/slides and improve the TUI action form.
- Held back because `pytest`, `ruff`, and `build` are not installed in this environment, and editing `cli/` requires a coordinated version bump, test run, and rebuilt `public/cli/` wheel artifacts.
