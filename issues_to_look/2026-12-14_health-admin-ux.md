# Health puts profile metrics and alerts before profile lookup

Medium priority · [Admin view](../src/modules/health/AdminView.tsx#L2005)

Four metrics and an alerts banner precede the profile toolbar. Multiple alerts can push profile selection farther down.

Place profile search and Add Profile near the heading. Keep urgent alerts visible and group routine alerts and metrics behind a summary.

- Desktop and iPad (1440 and 834 px) — Keep search, urgent alert access and the first profile visible together with multiple alerts.
- Mobile (390 × 664) — Keep urgent alerts prominent and profile selection reachable without scrolling through routine summaries. Check for overflow at 320 px.

Flagged by source review. Confirm with populated data before changing the layout across breakpoints.
