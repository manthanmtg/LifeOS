# Calendar admin view extraction

`src/modules/calendar/AdminView.tsx` combines data refresh, month navigation, and the month and agenda layouts in more than 500 lines. Extracting the calendar grid or refresh logic could make it easier to maintain while preserving keyboard navigation and polling behavior. This autonomous run held off because a safe extraction and review would exceed the small-change limit.
