---
id: widget-contract-enforcer
title: Widget Contract Enforcer Prompt
category: feature-quality
enabled: true
autonomousSafe: true
---

# Widget Contract Enforcer Prompt

## Objective

Pick one random dashboard widget from `src/modules/[module]/Widget.tsx` and ruthlessly enforce the LifeOS Widget Contract, ensuring they remain lightweight, constrained summary cards.

## Philosophy

Widgets are dashboard tiles—not mini-applications. `WidgetCard` grows with enlarged text instead of enforcing a fixed pixel cap or clipping overflow, so widgets stay compact through strict content limits rather than height caps. Simplicity and glanceability are paramount.

## Workflow

### 1. Pick a Target

- Select a random module's `Widget.tsx` (e.g., `src/modules/expenses/Widget.tsx`).

### 2. Audit

Evaluate the widget code against the Widget Contract rules:

- **Compact footprint**: Does the widget stay compact with a single hero metric and at most one detail element, without clipping overflow or loading oversized data?
- **Restricted Primitives**: Is it using undocumented layout structures, instead of exactly ONE recommended combo (e.g. `WidgetStat` + `WidgetHighlight`, `WidgetStat` + `WidgetMiniStats`, `WidgetStat` + `WidgetList`, or standalone `WidgetStat`)?
- **Data Fetching**: Is it querying `/api/content?module_type=X` to pull down the entire DB collection, instead of efficiently hitting `/api/widgets/summary`?
- **Interactivity**: Does the widget contain internal `<button>`, `<input>`, or standalone links? (Only the outer `WidgetCard` should route via `href`).
- **Overstuffed metrics**: Is it trying to show more than one hero metric + one detail element?

### 3. Fix (Small Scope)

- Choose one contract issue and make only the smallest reviewable fix. If it requires a broad rewrite, log it to `issues_to_look/` and stop.
- Refactor data fetching to use `fetchWidgetSummary` with the lightweight `/api/widgets/summary` endpoint, as required by the Widget Contract.
- Remove internal buttons or forms only after confirming their actions remain accessible in the linked module. If an action would be lost or its destination is unclear, document the issue in `issues_to_look/` and stop instead.
- Where the selected issue concerns layout, use the predefined `Widget*` primitives.

### 4. No-Op Conditions

- If the widget already abides faithfully by the contract and uses the correct primitives, log "Widget is strictly compliant" and stop.
- If refactoring the backend summary logic to power the widget is too large a task, log it to `issues_to_look/`.

### 5. Verify

- Run `pnpm check` to verify imports and props.
- If the app is running, observe the `/admin` dashboard to verify the widget renders compactly without clipped content, horizontal overflow, or stretched cards at enlarged text sizes.

### 6. Commit

- Commit with a message like: `refactor(todo): enforce WidgetContract by removing internal checkbox inputs`

## Issue Cleanup

If an issue from `issues_to_look/` is resolved, or if it is found to be already resolved, move the issue file to the `issues_to_look/resolved/` directory to keep things clean.
