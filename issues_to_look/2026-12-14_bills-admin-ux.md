# Bills pushes documents below summaries and folder grids

Medium priority · [Admin view](../src/modules/bills/AdminView.tsx#L420)

At the library root, three summary cards stack on phones. All subfolders appear before the first bill, so more folders push documents farther down.

Keep header search and upload accessible. Condense totals and offer a collapsible folder navigator above recent bills.

- Desktop and iPad (1440 and 834 px) — Show recent bills alongside folder access even with many folders. Preserve grid and list views.
- Mobile (390 × 664) — Show the first bill at the root with folders present. Keep folder navigation and upload within easy reach. Check for overflow at 320 px.

Flagged by source review. Confirm with populated data before changing the layout across breakpoints.
