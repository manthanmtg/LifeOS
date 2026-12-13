# Failing test: expenses AdminView "keeps settings available when expenses fail to load"

## Observed

`src/modules/expenses/__tests__/AdminView.test.tsx > ExpenseAdminView > keeps settings available when expenses fail to load` fails on a clean `main` checkout (verified 2026-12-13, main at `f7486e4`):

```
expect(element).toBeInTheDocument()
element could not be found in the document
❯ src/modules/expenses/__tests__/AdminView.test.tsx:185
```

The test expects a "Categories" heading to appear after the expenses fetch
fails, but the heading never renders in the jsdom run.

## Context

- Discovered during an autonomous `cli_beautifier` run while executing
  `pnpm check`; the failure reproduces identically with all run changes
  stashed, so it is pre-existing and unrelated to the CLI change.
- All other 1743 tests in `pnpm test` pass; lint, typecheck, and build pass.

## Suggested next step

Inspect `src/modules/expenses/AdminView.tsx` loading/failure flow: when the
initial `/api/content?module_type=expense` request rejects, the settings
panel (and its "Categories" heading) apparently does not mount in the test
environment. Either the failure path no longer renders the settings panel,
or the test's timing/mock setup drifted after a recent refactor of the
admin view.
