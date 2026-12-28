# AGENTS.md Widget Contract References Stale Symbols

During a `documentation_ghostwriter_prompt.md` pass on `src/components/dashboard`, two references in `AGENTS.md` under **Widget Contract** no longer matched the codebase:

1. `WIDGET_MAX_HEIGHT` is described as enforced by `WidgetCard` from `src/components/dashboard/widget-primitives.tsx`, but `WIDGET_MAX_HEIGHT` does not exist anywhere in `src/`.
2. `src/modules/_template/Widget.tsx` is listed as the reference implementation, but only `AdminView.tsx` and `README.md` currently exist in `src/modules/_template/`.

Per the prompt run contract, `AGENTS.md` was left unchanged during this autonomous run so a maintainer can reconcile the global widget contract text separately.
