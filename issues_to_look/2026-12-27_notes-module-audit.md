# Notes module audit

The notes module supports browsing, editing, quick capture, sharing, and dashboard summaries. `AdminView.tsx` and `Editor.tsx` both exceed 300 lines and are candidates for extracting focused components. A safe extraction needs a fuller review of their state and interactions than this small autonomous run permits, so no refactor was attempted. Preserve the existing editing, sharing, and navigation flows and verify them at desktop and mobile sizes when doing that work.
