# Audit crop history numeric coercion before tightening

`CropHistorySchema` coerces source and summary values with `z.coerce.number()`, which accepts inputs such as booleans and null as numbers. This can silently turn malformed values into measurements.

Before restricting inputs to numbers and numeric strings, audit existing crop-history documents for non-numeric inputs and migrate any affected records. Tightening the schema without that audit could prevent existing records from being edited.
