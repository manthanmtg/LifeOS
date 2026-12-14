# Ideas pushes the board below metrics and review cards

High priority · [Admin view](../src/modules/ideas/AdminView.tsx#L253)

Six metrics and an optional review queue appear before search and filters. Review cards stack on phones and the board follows below.

Use a review count that opens the queue, move metrics into Insights and keep capture and search near the board.

- Desktop and iPad (1440 and 834 px) — Show the first idea with a populated review queue. Keep list and board switching accessible.
- Mobile (390 × 664) — Show the first idea and New Idea on the initial screen. Allow status changes without dragging. Check for overflow at 320 px.

Flagged by source review. Confirm with populated data before changing the layout across breakpoints.
