# Bookshelf buries the library under reading statistics

High priority · [Admin view](../src/modules/bookshelf/AdminView.tsx#L273)

Six metrics occupy three rows on phones and two on portrait tablets. Yearly Goal and Top Rated can add more sections before search.

Lead with search, reading status and Add Book. Move goals and rankings into Insights and size covers to the available width.

- Desktop and iPad (1440 and 834 px) — With goals and ratings populated, show the first covers immediately and keep reading progress visible.
- Mobile (390 × 664) — Show search and the first book together without requiring a scroll past metrics. Check for overflow at 320 px.

Flagged by source review. Confirm with populated data before changing the layout across breakpoints.
