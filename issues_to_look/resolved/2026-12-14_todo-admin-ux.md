# Todo places performance metrics before quick entry

High priority · [Admin view](../src/modules/todo/AdminView.tsx#L373)

Focus Score, Velocity and Pressure stack vertically on phones before Quick Add, search, filters and the task list.

Lead with Quick Add and the active task list. Group sorting and filtering together and move performance metrics into Insights.

- Desktop and iPad (1440 and 834 px) — Keep quick entry and the first task visible across list and board layouts.
- Mobile (390 × 664) — Make Quick Add and the first task reachable on the initial screen. Keep the submit action visible with the keyboard open. Check for overflow at 320 px.

Flagged by source review. Confirm with populated data before changing the layout across breakpoints.
