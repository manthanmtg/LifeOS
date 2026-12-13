import type { CropConfig } from "../AdminView";
import type { PeriodData } from "./period-data";
import {
  evaluateAllCalculatedFields,
  type FormulaContext,
} from "../FormulaEngine";
// Build formula context for a period
function getFormulaContext(
  activeCrop: CropConfig,
  areaIds: string[],
  periodData?: PeriodData,
): FormulaContext {
  if (!periodData)
    return {
      areaValues: {},
      summaryValues: {},
      calculatedValues: {},
      areaIds,
    };

  // Build areaValues with numeric coercion
  const areaValues: Record<string, Record<string, number>> = Object.create(
    null,
  );
  for (const aId of areaIds) {
    areaValues[aId] = Object.create(null);
    for (const f of activeCrop.sourceFields) {
      areaValues[aId][f.id] =
        Number(periodData.source_data?.[aId]?.[f.id]) || 0;
    }
  }

  const summaryValues: Record<string, number> = Object.create(null);
  for (const f of activeCrop.summaryFields) {
    summaryValues[f.id] = Number(periodData.summary_data?.[f.id]) || 0;
  }

  // Build constants map from crop config
  const constants: Record<string, number> = Object.create(null);
  if (activeCrop.constants) {
    for (const c of activeCrop.constants) {
      constants[c.id] = c.value;
    }
  }

  return {
    areaValues,
    summaryValues,
    calculatedValues: {},
    areaIds,
    constants,
  };
}

// Evaluate all calculated fields for a period
export const calculatePeriod = (
  activeCrop: CropConfig,
  areaIds: string[],
  data?: PeriodData,
) =>
  evaluateAllCalculatedFields(
    activeCrop.calculatedFields,
    getFormulaContext(activeCrop, areaIds, data),
  );
