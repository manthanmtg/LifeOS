# Recurring Expenses delays subscription search and browsing

Medium priority · [Admin view](../src/modules/recurring-expenses/AdminView.tsx#L1046)

Three summary tiles and wrapping renewal notices precede search. Opening settings or the editor inserts a long form before the subscription list.

Keep search and Add Recurring Expense at the top. Condense renewal notices and open editing and settings in focused panels.

- Desktop and iPad (1440 and 834 px) — Keep the next renewal and first subscription visible. Preserve the current search when closing a panel.
- Mobile (390 × 664) — Show the first subscription with several upcoming renewals. Keep save reachable with the keyboard open. Check for overflow at 320 px.

Flagged by source review. Confirm with populated data before changing the layout across breakpoints.
