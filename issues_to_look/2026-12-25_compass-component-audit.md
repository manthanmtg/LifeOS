# Compass component audit

`AdminView.tsx` and `WorkspaceModal.tsx` exceed 300 lines and combine several board and workspace responsibilities. Consider extracting cohesive sections with their existing behavior and tests preserved. This run held back because a safe refactor would exceed the small, roughly 100-line scope of an autonomous prompt run.
