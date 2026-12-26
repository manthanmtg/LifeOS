---
id: test-coverage-adder
title: Test Coverage Adder Prompt
category: testing
enabled: true
autonomousSafe: true
---

# Test Coverage Adder Prompt

## Objective

Find **one untested or undertested file** in the LifeOS codebase and add meaningful test coverage for it. This is a growth prompt — you are expanding the safety net, one file at a time.

## Philosophy

Coverage grows like a garden. Each run plants a few seeds. Over many runs, the entire codebase is covered. Don't try to cover everything at once — just cover one thing well.

## Workflow

### 1. Find an Uncovered File

- Scan `src/` for files that have **no corresponding test file** (`.test.ts` / `.test.tsx`).
- Prioritize in this order:
  1. `src/lib/` utilities (pure functions, easiest to test)
  2. `src/app/api/` route handlers (critical paths)
  3. `src/modules/*/AdminView.tsx` components (complex UI logic)
  4. `src/components/` shared components
- If everything relevant has tests, pick the file with the **weakest coverage** (fewest test cases, missing edge cases).

### 2. Write Tests (One File Only)

- Create or extend the test file following existing patterns in the project.
- Write **5–15 focused test cases** covering:
  - Happy path (expected inputs → expected outputs)
  - Edge cases (empty arrays, null values, boundary conditions)
  - Error handling (invalid inputs, network failures via mocks)
- Use vi.mock() for external dependencies (MongoDB, fetch, next/navigation).
- Use vi.useFakeTimers() for time-dependent logic.
- Keep local fixtures small and explicit within the test file or a nearby `__tests__/fixtures` directory if needed.
- Use async testing helpers such as `waitFor` or `findBy*` for components that fetch data.
- For polymorphic content behavior, cover relevant `module_type` scenarios instead of only one happy-path payload.

### 3. No-Op Conditions

- If all critical files already have ≥80% coverage equivalent, log "coverage is healthy" and stop.
- If you can't figure out how to test a file without a massive test harness, log it to `issues_to_look/` with details on what's needed.

### 4. Verify

- Run the most relevant targeted test command first if one is obvious.
- Run `pnpm check` — all tests, linting, type checking, and build verification must pass per the shared prompt run contract.

### 5. Commit

- Commit with a message like: `test(lib/auth): add jwt verification edge case tests`
- List what was covered in the commit body.

## Issue Cleanup

If an issue from `issues_to_look/` is resolved, or if it is found to be already resolved, move the issue file to the `issues_to_look/resolved/` directory to keep things clean.
