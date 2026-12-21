import type { CropConfig } from "../AdminView";

// Compare the values that would be saved, including the defaults for older crops.
function snapshot(crop: CropConfig) {
  const name = crop.name.trim();
  return JSON.stringify({
    ...crop,
    name,
    id: crop.id.trim() || name.toLowerCase().replace(/[^a-z0-9]/g, "_"),
    sourceFields: crop.sourceFields.map((field) => ({
      ...field,
      totalsAggregation: field.totalsAggregation ?? "sum",
    })),
    calculatedFields: crop.calculatedFields.map((field) => ({
      ...field,
      unit:
        (field.format === "percentage" && field.unit === "%") ||
        (field.format === "currency" && field.unit === "₹")
          ? undefined
          : field.unit,
    })),
    constants: crop.constants ?? [],
    analyticsConfig: crop.analyticsConfig ?? {},
  });
}

export function cropChanged(original: CropConfig, draft: CropConfig) {
  return original !== draft && snapshot(original) !== snapshot(draft);
}
