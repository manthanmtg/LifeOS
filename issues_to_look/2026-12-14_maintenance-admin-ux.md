# Maintenance Log prioritizes counts over actionable tasks

Medium priority · [Admin view](../src/modules/maintenance/AdminView.tsx#L435)

Four statistics cards occupy two rows on phones and portrait tablets before task search and the existing filter disclosure.

Condense counts into a summary with shortcuts for overdue and upcoming work. Keep Add Task, search and filters together.

- Desktop and iPad (1440 and 834 px) — Make due dates and the first task visible without expanding the summary.
- Mobile (390 × 664) — Show search and the first task on the initial screen. Keep active filter counts and a clear action accessible. Check for overflow at 320 px.

Flagged by source review. Confirm with populated data before changing the layout across breakpoints.
