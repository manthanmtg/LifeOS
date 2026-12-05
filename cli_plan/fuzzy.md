# `lifeos fuzzy` — interactive command finder

Status: implemented (client 1.0.0a6). Module: `cli/src/lifeos/fuzzy.py`.

## Goal

An interactive picker that turns "I roughly know what I want" into a
correct command: fuzzy query → Tab accepts the best (typo-tolerant,
confidence-scored) match into an editable line → edit placeholders →
Enter runs it through the normal parser, in-process.

## Decisions

- **Stdlib-only picker** (termios/tty raw mode + ANSI redraws +
  `difflib` scoring). No new runtime dependency; the wheel stays small.
  macOS/Linux only; everything non-TTY raises `LocalError` (exit 2) so
  agents/CI fail fast with a usable hint.
- **Curated command list** in the client (`fuzzy.COMMANDS`), not
  server-catalog-generated: hand-picked templates for auth/modules/
  describe/expenses CRUD + expenses run actions, each with natural-
  language keywords ("log spending", "dining"). Adding a module later =
  one line. A test pins every template against `build_parser` so the
  list can never drift into invalid grammar.
- **Placeholders**: templates carry `<ID>`, `<VERSION>`,
  `<YYYY-MM-DD>` etc. as standalone tokens. Enter refuses to run while
  any `<...>` remains (deduplicated hint names them).
- **Tab semantics**: first Tab fills the best match; Tab again cycles
  to the next-best (`choose_fill_index`); any manual edit resets to the
  best match. Scores render as a percentage column.
- **Execution**: `shlex.split` → strip `lifeos` prefix → re-enter
  `main.main(tokens)`. Picker clears itself from the screen first, so
  the executed command owns the terminal normally.

## Scoring

Per query token: best of {exact 1.0, prefix 0.92,
`SequenceMatcher.ratio`, subsequence bonus 0.6 + 0.3·ratio} over command
words and keywords (keyword hits capped at 0.9×). Score = mean across
tokens, multiplied by 0.7 for each weak (< 0.4) token; below
`MIN_SCORE` (0.35) hidden. Empty query shows the curated order.

## Testing boundary

Everything except the raw-mode loop is pure and unit-tested
(`tests/test_fuzzy.py`): scoring/ranking on typos and keywords, cycling,
editor moves, placeholder refusal, executor (mocked `main.main`),
parser-roundtrip of the whole curated list, render truncation, no-TTY
guard, and `--help` wiring. The terminal loop is exercised via a real
pty smoke test (fill → edit-refusal → run → quit) instead of a fake-tty
harness; its correctness depends on OS behavior that mocks would lie
about.

## Migration / rollout

Ships with client 1.0.0a6; existing installs get it via
`lifeos update-self`. No server change. `public/cli` artifacts are
rebuilt in the same commit (release test pins wheel ↔ pyproject).
