# Crop History year locks

Add a lock icon next to each saved period heading in the Crop History spreadsheet. Clicking the icon opens a confirmation modal for either locking or unlocking that period.

- [x] Show the current lock state and make locked values and notes read-only. Skip locked periods in bulk saves and disable their delete actions.
- [x] Persist the lock on the server. Protect the selected crop and period against creation, updates, and deletion through both the browser API and CLI. Check both the source and destination if a record is moved to another crop or period.
- [x] Expose lock status and named lock and unlock actions in the CLI catalog. Use the same stored state as the spreadsheet and require explicit confirmation for state changes.
- [x] Verify that locking from either interface blocks writes from both, unlocking restores edits, and older records without a lock remain editable.
- [x] Update the CLI docs and ship matching client artifacts.

The lock applies to the selected crop and the exact displayed period, such as `2025-26`. Existing period labels are stored as strings, so a lock applies to the displayed column.
