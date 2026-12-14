# EMI Tracker places the portfolio summary before loan lookup

Medium priority · [Admin view](../src/modules/emi-tracker/AdminView.tsx#L435)

The portfolio overview precedes filters and loan cards. Multiple currency summaries compete with loan selection on narrow layouts.

Keep loan search and status controls near the heading. Show a compact portfolio summary with expandable per-currency details.

- Desktop and iPad (1440 and 834 px) — Show the first loan and search together with multiple currencies. Keep amounts separated by currency.
- Mobile (390 × 664) — Make loan selection reachable on the first screen and preserve search and status when returning from details. Check for overflow at 320 px.

Flagged by source review. Confirm with populated data before changing the layout across breakpoints.
