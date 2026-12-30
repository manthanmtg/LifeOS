---
id: dead-code-cleaner
title: Dead Code Cleaner Prompt
category: code-quality
enabled: true
autonomousSafe: true
---

# Dead Code Cleaner Prompt

## Objective

Find and remove **dead code** — unused exports, unreachable functions, orphaned files, commented-out blocks, and stale dependencies — to keep the codebase lean and navigable.

## Philosophy

Dead code is mental clutter. It misleads future developers (and AI agents), inflates the bundle, and makes the codebase feel heavier than it is. Removing a little each run keeps things clean.

## Workflow

### 1. Scan for Dead Code

Pick one category per run:

- **Unused exports**: Functions, constants, or types exported but never imported anywhere.
- **Commented-out code**: Large blocks of `// old implementation` that serve no purpose.
- **Orphaned files**: Files in `src/` that have no imports or framework-discovered entry point.
- **Stale dependencies**: Packages in `package.json` unused across application code, scripts, configuration, and tests.
- **Unused CSS**: Classes defined in stylesheets but never referenced in components.

### 2. Verify It's Actually Dead

- **Search thoroughly**: Use ripgrep to confirm the export/file/dependency is genuinely unused. Check dynamic imports, string-based references, and test files.
- **Check implicit usage**: Next.js discovers route and special files without imports; package scripts and tool configuration can use dependencies without importing them from `src/`. CSS classes may also be referenced by dynamically constructed names, global selectors, markup, or third-party components; trace those uses before removing a class.
- **Be conservative**: If there's any ambiguity, do NOT remove it. Log it to `issues_to_look/` with your analysis.

### 3. Remove (Small Batches)

- Remove **at most 5 dead items** per run.
- If removing something requires changing other files, keep the total diff under 30 lines.

### 4. No-Op Conditions

- If you scan the codebase and find no dead code in the selected category, report "no dead code found in [category]" in the run summary and stop without creating an `issues_to_look/` file.
- If the only dead code found is deliberately kept for future reference (e.g., explicitly marked WIP comments) or ambiguous, no-op.

### 5. Verify

- Run `pnpm check` — must pass cleanly.
- If anything breaks, revert immediately and log to `issues_to_look/`.

### 6. Commit

- Commit with a message like: `chore: remove unused formatCurrency export from utils`
- List what was removed and why in the commit body.

## Issue Cleanup

If an issue from `issues_to_look/` is resolved, or if it is found to be already resolved, move the issue file to the `issues_to_look/resolved/` directory to keep things clean.
