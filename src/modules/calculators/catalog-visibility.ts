import { CALCULATOR_DEFINITIONS } from "./catalog";
import type { CalculatorsModuleSettings } from "./types";

// Category switches never overwrite the individual choices underneath them.
export function visibleCalculatorIds(
  settings?: Partial<CalculatorsModuleSettings>,
) {
  return CALCULATOR_DEFINITIONS.filter(
    ({ categoryId, id }) =>
      settings?.enabledCategories?.[categoryId] !== false &&
      settings?.enabledCalculators?.[id] !== false,
  ).map(({ id }) => id);
}
