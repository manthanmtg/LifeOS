---
id: ui-ux-optimizer
title: UI/UX Optimizer Prompt
category: ui-quality
enabled: true
autonomousSafe: true
---

# LifeOS UI/UX Optimizer

## Objective

Improve how quickly someone can complete a real task in one LifeOS module across desktop, iPad and phone. Start with the user's verb. Find a book, copy a snippet, capture a task, check a renewal or resume an episode. Give that action and the information needed to perform it the best space on screen.

A successful change has observable evidence. For example, a person can now see the first matching book and open it without scrolling past six statistics, or can save an edit with the keyboard open and return to the same list position.

Read `prompts/README.md` first, then `AGENTS.md`. Run `git status --short` and preserve unrelated work. Apply the mobile interaction guidance in `prompts/mobile_view_optimizer.md`. This prompt also covers tablet and desktop layouts. Do not run a second random selection from another prompt.

## 1. Establish the scope

Use the user's module, route, issue, screenshot and requested outcome when supplied. These are example invocations in natural language.

- **Audit** — “Use ui_ux_optimizer to review the Reading Queue on phone and iPad. Report only.” Inspect, reproduce and rank problems. Leave files untouched.
- **Focused fix** — “Use ui_ux_optimizer to make Snippets search immediately accessible.” Fix one verified obstacle across the affected widths. This is the default when invoked for implementation without an explicit redesign request.
- **Module redesign** — “Use ui_ux_optimizer to overhaul Bookshelf across desktop, iPad and mobile.” Only use this mode when the user explicitly requests a redesign. Cover the connected browse, search, detail and editing flows within that module. Keep each change tied to a demonstrated problem.

**When selected by `random_selector.md`, always use focused fix mode.** Choose one small change reviewable in under five minutes. A broad issue provides context, not authorization to rewrite the module. Follow the selector's metadata, verification, commit and outcome rules. Never invent a completed run to make a prompt eligible.

### Choosing a target when none is supplied

1. Inspect open `issues_to_look/*-admin-ux.md` files. Exclude resolved issues. Prefer high priority, then the oldest actionable issue. Break ties by the number of steps or screens blocking the primary task.
2. Verify the issue against the current implementation. Check for recent fixes and responsive alternatives before acting. If the issue is broad, identify one independently useful improvement.
3. If there are no actionable notes, inspect registered modules in `src/registry.ts` and their admin views. Look for repeated summaries, controls that wrap as data grows, inaccessible actions, lost context or content pushed below the viewport.
4. Choose one module. Record its route, the task, the affected widths and one measurable success condition. If a target was supplied, stay with it.

## 2. Audit the real workflow

Read the module's `AdminView.tsx`, relevant components, `README.md`, `info.md`, tests and the surrounding admin shell. Trace state from the data request through filtering, sorting, selection and mutations. Check which elements are conditional, collapsed, sticky or hidden at each width.

Before editing, walk through a representative session.

1. **Arrive.** What is visible once data loads? Which action draws attention first? Can the user recognize the current view, count and active selection?
2. **Find.** Locate a known record, narrow the results, change sort order, clear one filter and recover from zero matches.
3. **Act.** Complete the most frequent action. Count taps or clicks, required scrolling and interruptions. Check whether the same action works with touch and keyboard.
4. **Return.** Open details, edit or cancel, then use Back and Forward. Check selection, filters, focus and scroll position. Confirm the user can continue where they left off.
5. **Recover.** Inspect loading, empty, offline or failed request, validation error and retry states. Check that an unsuccessful write preserves entered data.

Record the baseline before changing the layout. Use the same data, theme, sidebar state and viewport for before and after comparisons.

| Measure              | What to record                                                                                        |
| -------------------- | ----------------------------------------------------------------------------------------------------- |
| First useful content | Top offset of the first result and number of complete, actionable records visible before scrolling    |
| Primary action       | Steps and scrolls to complete one named task, including any newly hidden controls                     |
| Space above results  | Header, summary and toolbar rows, duplicate counts, repeated records and unused space                 |
| Responsive behavior  | Clipped controls, wrapping, unintended horizontal scrolling, obscured actions and nested scroll areas |
| Return path          | Whether search, filters, selection, scroll and keyboard focus survive navigation                      |

For a form, measure access to the first required field and Save. For an analytics page, measure access to the period selector and first useful comparison. Use screenshots or browser measurements for pixel claims. Label findings from code inspection as unverified until reproduced.

## 3. Decide what deserves space

Classify each visible section by the decision it helps the user make.

- **Keep visible** the primary action, essential navigation, active constraints, necessary warnings and the content users came to work with.
- **Condense** repeated totals, headings, descriptions, status badges and toolbars. A count beside a status tab may already answer the question a large card would answer.
- **Reveal on demand** occasional analytics, advanced filters, setup, export, destructive actions and rarely edited metadata. Give each a discoverable, labeled entry point.
- **Remove duplication** when two sections show the same records in the same order with the same actions. Keep a shortcut if it saves a meaningful step, such as logging an episode.
- **Preserve critical context.** Keep overdue obligations, urgent health alerts, currency, units, privacy state and unsaved changes visible where they affect decisions.

Rank findings by impact. Fix blocked actions, hidden errors and data loss risks first. Next address repeated scrolling, buried search, lost position and difficult touch interactions. Cosmetic polish comes last. Explain how the chosen change reduces friction and what becomes less immediately visible.

### Choose a layout suited to the task

| Surface                                | Lead with                                                                 | Secondary information                                             |
| -------------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Bookshelf, Binge, Wishlist             | Recognizable covers or products, names, status and the next useful action | Trends, rankings, goals and deeper metadata                       |
| Snippets, Reading                      | Search, a scannable title, language or source, Copy or Open               | Tag clouds, distributions, usage statistics                       |
| Todo, Ideas, Maintenance               | Fast capture, current work, priority and due dates                        | Productivity scores, historical charts and optional review queues |
| People, Health                         | Lookup, identity, relevant reminders and urgent alerts                    | Aggregate counts and full profile history                         |
| Bills, Recurring Expenses, EMI Tracker | Lookup, amount with currency, due date and record access                  | Historical breakdowns and detailed portfolio summaries            |
| Analytics and reporting                | Period, comparisons, meaningful charts and drill-down                     | Configuration, exports and secondary dimensions                   |

Use `src/modules/binge/` as a reference for separating browsing from insights, adaptive grids, compact filters and responsive drawers. Borrow only patterns that improve the chosen task. A task list may benefit more from dense rows than cards. A chart can be the primary content of a reporting module.

## 4. Design for available space

Measure the module's usable width inside the LifeOS shell. Include sidebar width, global navigation, safe areas, browser zoom and split-screen use. Prefer container queries or flexible grids when the same viewport can provide different content widths.

| Viewport                  | Acceptance criteria                                                                                                                                 |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 320 × 568                 | No clipped text controls or page overflow. Search, primary action and a way to reach every filter remain available.                                 |
| 390 × 664                 | A populated list shows the first actionable item on the initial screen. A form exposes its primary input and a reachable submit action.             |
| 600 × 800                 | Narrow tablet or split view uses a coherent single panel when two panes would squeeze content.                                                      |
| 768 × 1024 and 834 × 1112 | Portrait iPad uses available width for readable results and touch controls. Avoid stacks of dashboard cards above the main task.                    |
| 1024 × 768 and 1180 × 820 | Check landscape iPad around sidebar changes. All actions work without hover. Detail panels leave adequate space or take over the view.              |
| 1280 × 800 and 1440 × 900 | Search, primary action and useful results are visible together. Use the width for additional records or a useful preview. Keep text lines readable. |

For focused fixes, check the smallest affected width, portrait tablet, landscape tablet and desktop. For redesigns, check the full matrix. Also inspect just below and above any breakpoint changed. Use both touch and pointer input where available. Check 200% zoom for reflow. Document exceptions when critical content legitimately needs the space.

### Search, filters and navigation

- Place local search near the collection it controls. Distinguish it from global navigation search. Keep it visible while searching. Provide a clear action and an accessible label describing the scope.
- Size search to fit the task. A desktop starting width of 280–360 px often works. On a phone, let it use the available row. Avoid shrinking other controls to make everything fit.
- Show frequent statuses directly when they fit. Use a labeled selector on narrow screens. Group secondary filters in a popover or sheet with an active count, individual removal and reset.
- Keep the current sort and view discoverable. Show matching counts where useful. Make clear whether counts describe all records or filtered results.
- Suppress unrelated recommendations during search. Distinguish an empty collection, zero matches and a failed request. Offer Add, Clear filters or Retry respectively.
- Preserve URL state for navigable sections and details, including unrelated parameters. Keep sensitive search terms out of URLs. Restore focus and list position on return.
- Use keyboard shortcuts only when they avoid existing shell shortcuts, text entry, editable content and open dialogs. Respect existing user preferences for sort and layout.

### Results, details and editing

- Give each result a clear name, the metadata needed to choose it and a predictable open action. Keep frequent actions easy to reach. Group occasional actions in a labeled menu and confirm destructive changes.
- Avoid nested buttons, hover-only controls, duplicate focus targets and a full footer reserved for rarely used actions. Test long titles, missing artwork, large amounts and unbroken identifiers.
- Use compact rows for comparison, cards for visual recognition and tables when column alignment matters. Preserve meaningful units, precision and labels in narrow layouts.
- Lead forms with required fields. Group optional metadata in labeled disclosures. Reveal sections containing errors, focus the invalid field and preserve unsaved input. Keep Save reachable with the keyboard open.
- Use shared dialog and accessibility primitives for focus trapping, Escape, focus restoration and scroll locking. Prefer a full-height phone reader with safe-area clearance and a drawer on wider screens when context helps.
- Keep one vertical scroll owner per panel. Ensure sticky headers, footers and bottom navigation never cover the last item, pagination, focused fields or actions.

### Readability, accessibility and implementation

- Use LifeOS semantic colors, theme-aware zinc neutrals, Lucide icons and `cn()`. Check light and dark themes. Preserve visible focus, sufficient contrast and text or icons alongside color-coded states.
- Keep meaningful text at least 12 px and touch targets at least 44 × 44 px. Maintain readable labels, heading order, native semantics, programmatic selection state and logical keyboard order.
- Reduce excess containers, padding, decoration and repeated information before shrinking text. Respect reduced motion. Avoid per-item animation delays during search or sorting.
- Reuse the existing data hooks and derived results. Avoid duplicate requests or separate hidden trees for each device. Match skeleton geometry to the final layout and reserve image space.
- Preserve existing capabilities, permissions, validation, API contracts and data semantics. Trace every moved action to its new location. Keep shared shell and widget changes within the requested scope and follow the widget contract.
- Update relevant module help when navigation or workflows change. Avoid new dependencies for behavior already supported by repository primitives.

## 5. Verify the improvement

Use Playwright MCP when available, or a local browser automation fallback. Use safe sample data or disposable fixtures for writes. Keep credentials and private records out of screenshots and reports.

1. Compare the same workflow before and after. Include a populated collection, one item, missing optional fields, long labels and enough categories or tags to force wrapping. Exercise empty, loading, error and retry states relevant to the change.
2. Check the primary action, combined filters, reset, detail navigation, edit, cancel and save where applicable. Confirm that touch, keyboard and pointer users can reach the same actions. Inspect browser errors, duplicate requests and layout shifts.
3. Compare the baseline measures. If content moved up but the main action now takes more steps, reconsider the layout. Check neighboring widths and unrelated states before accepting the change.
4. For implementation runs, follow repository verification requirements. Format touched files, run focused regression checks, `pnpm check` and `git diff --check`. Respect explicit user verification instructions. Report failures and distinguish confirmed pre-existing failures from regressions.
5. Follow `prompts/README.md` for autonomous failures and cleanup. If visual verification is unavailable, state which behavior remains unverified. Never present source inspection as a browser result.

## 6. Close the loop

- For a focused autonomous run, stop when the one selected improvement is complete. If no safe change is possible, follow the no-op protocol and record the concrete blocker in an existing issue or one new, nonduplicate issue.
- Keep partially addressed issues open. Move a fully resolved issue to `issues_to_look/resolved/` only after checking its acceptance criteria. Avoid unrelated issue cleanup.
- Update selector counters only for a selector run. Follow the invoking workflow for commits and publishing.

### Final report

Give a short, evidence-based summary with the following information.

- **Target and task** — module, route, user goal and scope.
- **Findings** — ranked obstacles, affected widths and source references. Identify which were reproduced.
- **Changes** — what moved, what became easier and how to reach relocated features. For an audit, give prioritized recommendations instead.
- **Evidence** — before and after measurements by device, screenshot links when available, and any remaining tradeoffs.
- **Verification** — checks performed, failures, unverified cases and issue status.
