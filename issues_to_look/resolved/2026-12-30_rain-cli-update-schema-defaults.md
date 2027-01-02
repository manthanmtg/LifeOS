# Rain CLI update schemas populate defaults before empty-object refinement

While adding unit tests for `src/lib/cli/adapters/rain.ts`, we observed that:

- `RainAreaUpdateInputSchema.safeParse({})` succeeds with `{ is_active: true }` because `RainAreaSchema.shape.is_active` defines `.default(true)`, and Zod v4's `.partial()` preserves `.default(...)` so `.refine((value) => Object.keys(value).length > 0)` sees a populated object.
- `RainEntryUpdateInputSchema.safeParse({})` similarly succeeds with default `rainfall_unit` / `source` values.

## Proposed Fix

Remove defaults on the partial update schemas (or check raw input keys before defaults are applied, e.g. using `.unwrap()` / rebuilding the partial shape without defaults) and re-add empty-object rejection assertions in `src/lib/cli/__tests__/rain.test.ts`.

## Why Held Back

This run was scoped to `test_coverage_adder.md` (adding tests for one file without modifying production code).
