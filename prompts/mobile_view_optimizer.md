---
id: mobile-view-optimizer
title: Mobile View Optimizer Prompt
category: ui-quality
enabled: true
autonomousSafe: true
---

# Mobile View Optimizer Prompt

## Objective

Find and fix one mobile usability issue in LifeOS without changing desktop behavior or broad app architecture.

## Scope

Pick one small, user-facing surface:

- a dashboard widget in `src/modules/*/Widget.tsx`
- a module admin view
- a shared layout or navigation component
- a public or shared link site (`src/app/shared/**/*`, `src/modules/*/components/Shared*.tsx`)
- a loading, empty, or error state visible on small screens

Optimize one issue only.

## Mobile UI/UX Contract (Module Standard)

Encourage these mobile layout and interaction patterns across all LifeOS modules and shared surfaces:

### 1. Navigation & URL State

- Below the desktop sidebar breakpoint (`lg`), avoid wide horizontal multi-tab rails that push tabs offscreen. Prefer a compact bottom navigation bar (up to 4 primary destinations, with a **More** sheet for secondary sections) plus bottom clearance and `env(safe-area-inset-bottom)` padding.
- Verify that fixed bottom bars never cover bottom-most buttons, pagination, or form actions: ensure the page/scroll container reserves enough bottom clearance (`calc(5.5rem + env(safe-area-inset-bottom))`), and watch out for unlayered module CSS (`padding`, `padding-bottom`, `padding-block-end`) overriding Tailwind utility classes like `pb-24`.
- Keep a single active content panel and one instance of data hooks; preserve the existing desktop navigation.
- On shared read-only link sites without the admin sidebar (such as crop history Easy Read/Spreadsheet or shared expense spaces), keep view switchers, entity/crop pickers, and period selectors reachable near the top without anchor jumps to footer forms, and avoid pushing hero metrics below the fold on mobile.
- Use URL query parameters (e.g., `?tab=`, `?section=`, `?id=`) as the source of truth for active sections and detail views so browser Back/Forward works and unrelated query params are preserved.
- Programmatically indicate the current destination and label sheets/menus with the shared dialog primitives.

### 2. First-Fold & Task-First Prioritization

- At `390 × 664` (and down to `320 px` width), primary actions and content must be reachable on first paint without scrolling past stacked summary cards, multi-field filters, or advanced settings:
  - **Lists & History**: Place search and a compact **Filters** button (with active filter count and clear action) above the list; move multi-field filter controls into a sheet so the first item card appears in the initial viewport.
  - **Forms & Builders**: Lead with the primary input and launch/save action above the fold; tuck advanced/secondary options into labeled disclosures or focused sub-editors.
  - **Settings & Admin**: Replace long vertical stacks of summary cards and resource lists with a compact index (showing counts or status) that opens focused sub-sections with a clear Back action.

### 3. Compact Cards Instead of Wide Tables

- Below desktop width, render tappable cards instead of wide multi-column tables while sharing filter state, derived rows, and data hooks with the desktop table.
- Lead each card with scanable essentials (title/name, status, source/cadence, timestamp, duration, and failure indicator).
- Collapse dense inline sub-lists into expandable summaries, and move secondary row actions (duplicate, delete, export) into an action menu rather than a crowded action strip.
- Use separate visible focus targets for desktop rows and mobile cards so hidden elements cannot steal focus, and restore scroll position and focus when returning from a detail view.

### 4. Full-Height Mobile Readers & Drawers

- Open detail views/drawers as full-height edge-to-edge mobile readers (`100dvh` + safe-area insets) with a back button, title/status header, and a single row of section tabs that fits at `320 px`.
- Use shared overlay primitives for focus trap, `Escape` handling, and focus restoration.
- Give each section **one vertical scroll container** (no nested scroll traps).
- Group item actions into a single labeled menu and require confirmation for destructive or stop/cancel actions on mobile.

### 5. Logs, Output & Scroll Anchoring

- Default to wrapped, selectable text that breaks long unbroken tokens/paths within the viewport width (zero horizontal overflow).
- Show the message first with compact timestamp and status/severity; keep structured metadata/JSON collapsed until expanded.
- Keep live/connection status and primary filters outside the scroll area; move secondary details into secondary controls.
- **Smart tail-follow**: Start live streams at the latest entry, but suspend auto-follow when the user scrolls away from the tail or expands an older entry, offering a **Jump to latest** control.

### 6. Touch Targets, Forms & Keyboard Safety

- Keep interactive targets at least `44 px` (`min-h-[44px]`), with explicit labels for icon, reorder, and remove controls.
- Use safe-area padding and **one scroll owner** in mobile modals/editors.
- Ensure focused inputs and primary submit/save actions remain reachable when the on-screen keyboard is open, without bottom navigation covering either.
- Preserve readable text sizes without viewport-based font scaling, keep hover/focus/disabled/active states intact, and use existing semantic colors, `zinc-*` neutrals, spacing, and component patterns.

## Workflow

### 1. Audit

Pick one target to audit at mobile and desktop widths:

```bash
{ find src/modules \( -name "_template" -o -name "__tests__" \) -prune -o \( -name "Widget.tsx" -o -name "AdminView.tsx" -o -path "*/components/Shared*.tsx" \) -print; find src/components src/app/shared -name "__tests__" -prune -o -name "*.tsx" ! -name "*.test.tsx" ! -name "*.spec.tsx" -print; find src/app/shared -name "*.css"; find src/app -name "loading.tsx"; } | sort -u | sort -R | head -n 1
```

Review the target through code inspection, existing responsive classes, and nearby layout patterns. Prefer fixes where the issue is visible from the markup or styles.

### 2. Fix One Thing

Make the smallest safe change that improves mobile view while preserving desktop layout. Do not redesign the target, introduce dependencies, or rewrite component structure.

### 3. No-Op Conditions

Stop without creating an issue if the target is already mobile-safe or an existing issue note tracks the same problem.

Log an issue in `issues_to_look/` and stop if:

- the fix requires a broad layout rewrite
- the behavior cannot be verified safely from local context

### 4. Verify

- Run `pnpm check`.
- Run `git diff --check`.
- If the app is already running, inspect the changed surface at mobile and desktop widths.

### 5. Commit

Use a message like `fix(ui): improve mobile widget layout`.

## Issue Cleanup

If an issue from `issues_to_look/` is resolved or found to be resolved, move it to `issues_to_look/resolved/`.
