---
id: loading-skeleton-auditor
title: Loading Skeleton Auditor Prompt
category: ui-quality
enabled: true
autonomousSafe: true
---

# Loading Skeleton Auditor Prompt

## Objective

Pick one random module, page, or dynamic import block and ensure it utilizes a rich skeleton/shimmer loading state rather than a blank screen or a plain text "Loading..." indicator.

## Philosophy

A premium user experience masks latency with beautiful, contextual loading indicators. Blank screens cause confusion; bare spinners look unpolished. Presenting a skeleton that matches the eventual content structure provides the perception of speed and reliability.

## Workflow

### 1. Pick a Target

- Select a dynamic Next.js App Router layout/page (`src/app/**/loading.tsx` or `page.tsx`).
- Select a module's `AdminView.tsx` or `Widget.tsx` that fetches client-side data.
- Check a `next/dynamic` import statement.

### 2. Audit the Selected Target

Check for these common gaps:

- **Missing Next.js Loaders**: Missing `loading.tsx` in a route group that incurs server-side fetching latency. Public blog navigation is an intentional exception: `BlogLink.tsx` supplies delayed navigation skeletons and `src/app/blog/[slug]/reader-skeleton.tsx` supplies the post-loading shell; do not add `src/app/blog/loading.tsx` just to satisfy this check.
- **Basic Spinners/Text**: Components that conditionally render `<div>Loading...</div>` or `<Spinner />` instead of a skeleton primitive.
- **Dynamic Import Violations**: `next/dynamic` imports lacking the `{ loading: () => <Skeleton /> }` _object literal_ as the secondary argument.
- **Widget States**: Widgets that fail to pass a `loading` prop to `WidgetCard` (which renders the built-in `animate-pulse` skeleton in `src/components/dashboard/WidgetCard.tsx`) or fail to clear `loading` in a `.finally()` / `finally` block (or hook state such as `loaded`).

### 3. Fix (Small Scope)

- Add a skeleton screen leveraging primitives like `SkeletonBlock`, `WidgetSkeleton`, `AdminModuleSkeleton`, or `PublicModuleSkeleton` from `src/components/ui/Skeletons.tsx`.
- Fix the `next/dynamic` import syntax properly.
- Fix **1 component or route** per run.

### 4. No-Op Conditions

- If every applicable loading state in the selected target is already handled cleanly, log "Loading states look polished" and stop. Check that loading is cleared on both success and failure; the presence of a skeleton or `loading` prop alone does not establish that the state works correctly.
- If identifying the right loading primitive requires designing new complex shapes, document the need in `issues_to_look/`.

### 5. Verify

- Run `pnpm check` (includes `pnpm build` to validate dynamic import syntax and type bindings) instead of running `pnpm build` separately first.

### 6. Commit

- Commit with a message like: `perf(people): inject AdminModuleSkeleton during initial chunk load`

## Issue Cleanup

If an issue from `issues_to_look/` is resolved, or if it is found to be already resolved, move the issue file to the `issues_to_look/resolved/` directory to keep things clean.
