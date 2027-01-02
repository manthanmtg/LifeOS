# Typecheck fails in CLI and notification tests

During the accessibility improver run, `pnpm typecheck` failed on existing TypeScript errors in `src/lib/cli/__tests__/body.test.ts`, `extended-life.test.ts`, `rain.test.ts`, and `src/lib/notifications/__tests__/channel-config.test.ts`. The errors include mismatched mock and context types, unknown payload types, and a spread argument type error. These files were unchanged by the run.

Investigate and correct the test types, then rerun `pnpm typecheck`. The accessibility change was reverted under the prompt verification contract. The focused `ModuleChannels` tests passed with `NODE_ENV=test`; lint passed with three existing warnings.
