# Reading Queue lets metrics and tags crowd out saved links

High priority · [Admin view](../src/modules/reading/AdminView.tsx#L289)

Five metrics use three rows on phones. Every unique tag becomes a wrapping filter above the queue.

Lead with search, unread status and Read Next. Put tags and content types in a filter picker and move reading statistics into Insights.

- Desktop and iPad (1440 and 834 px) — Keep the first saved link in view as tag counts grow. Make priority and domain easy to scan.
- Mobile (390 × 664) — With 30 tags, show search and the first link on the initial screen. Keep open and complete actions accessible. Check for overflow at 320 px.

Flagged by source review. Confirm with populated data before changing the layout across breakpoints.
