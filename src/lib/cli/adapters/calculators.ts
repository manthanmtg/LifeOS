/**
 * Calculators CLI adapter (`calculator_profile`).
 *
 * Calculator definitions ship in code (`src/modules/calculators/catalog.ts`);
 * user enable/disable preferences live in `system.calculatorsSettings`.
 */

import type { Db } from "mongodb";
import { z } from "zod";
import {
  buildDefaultCalculatorsSettings,
  CALCULATOR_CATEGORIES,
  CALCULATOR_DEFINITIONS,
} from "@/modules/calculators/catalog";
import { CliErrors, zodDetails } from "../errors";
import {
  matchesSearchFields,
  parseBooleanFilter,
  parseDeclaredFilters,
  type ContentActionContext,
} from "./content";

export const CalculatorComputeInputSchema = z
  .object({
    values: z
      .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
      .optional(),
  })
  .catchall(z.union([z.string(), z.number(), z.boolean()]));

async function loadCalculatorSettings(db: Db) {
  const doc = await db
    .collection<{
      _id: string;
      calculatorsSettings?: {
        enabledCategories?: Record<string, boolean>;
        enabledCalculators?: Record<string, boolean>;
      };
    }>("system")
    .findOne({ _id: "global" });
  const defaults = buildDefaultCalculatorsSettings();
  return {
    enabledCategories: {
      ...defaults.enabledCategories,
      ...(doc?.calculatorsSettings?.enabledCategories ?? {}),
    },
    enabledCalculators: {
      ...defaults.enabledCalculators,
      ...(doc?.calculatorsSettings?.enabledCalculators ?? {}),
    },
  };
}

function isCalculatorEnabled(
  id: string,
  categoryId: string,
  settings: {
    enabledCategories: Record<string, boolean>;
    enabledCalculators: Record<string, boolean>;
  },
): boolean {
  return (
    settings.enabledCategories[categoryId] !== false &&
    settings.enabledCalculators[id] !== false
  );
}

export function createCalculatorsAdapter() {
  const categoryMap = new Map<string, string>(
    CALCULATOR_CATEGORIES.map((c) => [c.id, c.name]),
  );

  return {
    async list(ctx: ContentActionContext) {
      const filters = parseDeclaredFilters(ctx.query, [
        "category",
        "enabled",
        "search",
      ]);
      if (filters.category && !categoryMap.has(filters.category)) {
        throw CliErrors.invalidInput(
          `category must be one of: ${CALCULATOR_CATEGORIES.map((c) => c.id).join(", ")}.`,
        );
      }
      const enabledFilter = parseBooleanFilter("enabled", filters.enabled);
      const settings = await loadCalculatorSettings(ctx.db);

      const items = CALCULATOR_DEFINITIONS.filter((def) => {
        if (filters.category && def.categoryId !== filters.category)
          return false;
        const enabled = isCalculatorEnabled(def.id, def.categoryId, settings);
        if (enabledFilter !== undefined && enabled !== enabledFilter)
          return false;
        const categoryName = categoryMap.get(def.categoryId) ?? def.categoryId;
        return matchesSearchFields(
          [
            def.id,
            def.name,
            def.shortName,
            def.description,
            def.categoryId,
            categoryName,
          ],
          filters.search,
        );
      }).map((def) => ({
        id: def.id,
        name: def.name,
        shortName: def.shortName,
        categoryId: def.categoryId,
        categoryName: categoryMap.get(def.categoryId) ?? def.categoryId,
        enabled: isCalculatorEnabled(def.id, def.categoryId, settings),
        description: def.description,
      }));

      return { data: items, nextCursor: null };
    },

    async get(ctx: ContentActionContext) {
      const def = CALCULATOR_DEFINITIONS.find((c) => c.id === ctx.id);
      if (!def) {
        throw CliErrors.recordNotFound(
          "calculators",
          `Unknown calculator "${ctx.id ?? ""}".`,
        );
      }
      const settings = await loadCalculatorSettings(ctx.db);
      return {
        data: {
          id: def.id,
          name: def.name,
          shortName: def.shortName,
          categoryId: def.categoryId,
          categoryName: categoryMap.get(def.categoryId) ?? def.categoryId,
          enabled: isCalculatorEnabled(def.id, def.categoryId, settings),
          description: def.description,
          inputs: def.inputs,
        },
      };
    },

    async calculate(ctx: ContentActionContext) {
      const def = CALCULATOR_DEFINITIONS.find((c) => c.id === ctx.id);
      if (!def) {
        throw CliErrors.recordNotFound(
          "calculators",
          `Unknown calculator "${ctx.id ?? ""}".`,
        );
      }
      const parsed = CalculatorComputeInputSchema.safeParse(
        ctx.body?.input ?? {},
      );
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Calculator input failed validation.",
          zodDetails(parsed.error),
        );
      }
      const rawValues = parsed.data.values
        ? parsed.data.values
        : Object.fromEntries(
            Object.entries(parsed.data).filter(([k]) => k !== "values"),
          );
      const inputsUsed: Record<string, string> = {};
      for (const field of def.inputs) {
        const provided = rawValues[field.key];
        inputsUsed[field.key] =
          provided !== undefined ? String(provided) : field.defaultValue;
      }
      const result = def.compute(inputsUsed);
      return {
        data: {
          id: def.id,
          name: def.name,
          categoryId: def.categoryId,
          categoryName: categoryMap.get(def.categoryId) ?? def.categoryId,
          inputsUsed,
          result,
        },
      };
    },
  };
}
