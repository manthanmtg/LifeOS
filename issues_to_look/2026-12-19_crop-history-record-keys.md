# Audit crop history record keys before tightening validation

`CropHistorySchema` accepts arbitrary string keys in `source_data` and
`summary_data`, including nested source and field IDs. Bounding or validating
those keys could reject existing records when they are edited, and their stored
values have not been inventoried in this autonomous run.

Before tightening the schema, inspect existing source and field IDs and the
configuration that generates them, choose compatible length and character
constraints, and migrate or preserve legacy keys. Add schema and edit-route
tests for both current and migrated records.
