# Wishlist stacks list navigation, statistics and filters above wishes

High priority · [Admin view](../src/modules/wishlist/AdminView.tsx#L637)

List tabs wrap, four metrics stack on phones, and status, search, priority, category and sort controls precede products.

Use a compact list picker, search and Add Wish. Group secondary filters and move spending summaries into Insights.

- Desktop and iPad (1440 and 834 px) — Show the selected list and first product row even with many lists. Keep list management accessible.
- Mobile (390 × 664) — Show the first wish alongside search. Preserve the selected list when changing filters. Check for overflow at 320 px.

Flagged by source review. Confirm with populated data before changing the layout across breakpoints.
