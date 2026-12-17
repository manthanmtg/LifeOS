# Split the blog editor hook incrementally

The blog module's `useBlogEditor.ts` is over 1,000 lines and combines editor state, local draft recovery, persistence, and post management. Its existing behavior includes autosave and conflict handling, so extracting it safely requires careful tracing and focused regression coverage.

Consider separating one responsibility at a time behind the existing hook interface, beginning with local draft persistence. This was deferred because a broad refactor would exceed the autonomous run's small review scope.
