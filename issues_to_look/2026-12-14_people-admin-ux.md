# People separates contact search from its results

Medium priority · [Admin view](../src/modules/people/AdminView.tsx#L319)

Four summary cards occupy two rows below desktop width. Relationship filters add more space between search and the first contact.

Keep search next to results. Condense birthdays and follow-ups into shortcuts and group relationship filters in a picker.

- Desktop and iPad (1440 and 834 px) — Keep matching contacts directly below search while retaining access to birthdays and follow-ups.
- Mobile (390 × 664) — Show the first match with search and filters visible. Restore the list position after opening a profile. Check for overflow at 320 px.

Flagged by source review. Confirm with populated data before changing the layout across breakpoints.
