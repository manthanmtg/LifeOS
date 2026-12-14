# Snippets puts analytics ahead of code search

High priority · [Admin view](../src/modules/snippets/AdminView.tsx#L267)

Six metrics, Top Languages and Trending Tags can precede the search field. Language chips then wrap above the code.

Put search, favorites and language selection first. Move library statistics into Insights and offer a compact list with code previews.

- Desktop and iPad (1440 and 834 px) — Keep matching snippets and a readable preview in view. Use one pane when space is limited.
- Mobile (390 × 664) — Show search and the first match even with many languages and tags. Keep Copy accessible by touch. Check for overflow at 320 px.

Flagged by source review. Confirm with populated data before changing the layout across breakpoints.
