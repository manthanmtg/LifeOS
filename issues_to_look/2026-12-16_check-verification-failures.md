# Verification failures during performance tuner run

`pnpm check` on main at 2a6dff37 passed lint, typecheck and build but failed two tests:

- `TypographyFloor.test.ts` reports text below 12px in `src/modules/reading/components/ReadingFilters.tsx` and `src/modules/warranty/AdminView.tsx`.
- `src/modules/habits/__tests__/AdminView.test.tsx` timed out after 5 seconds in the accessible disclosure and color picker test.

The attempted warranty list optimization was reverted in accordance with the prompt run contract. Investigate the typography violations and whether the habits timeout is reproducible before retrying the optimization.
