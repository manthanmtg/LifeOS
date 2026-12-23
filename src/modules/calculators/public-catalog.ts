import "server-only";
import { getDb } from "@/lib/mongodb";
import type { SystemConfig } from "@/lib/types";
import { visibleCalculatorIds } from "./catalog-visibility";
import type { CalculatorsModuleSettings } from "./types";

// Visitors cannot read /api/system. Only send known, visible IDs to the browser.
export async function getPublicCalculatorIds() {
  const db = await getDb();
  const system = await db.collection<SystemConfig>("system").findOne<{
    calculatorsSettings?: Partial<CalculatorsModuleSettings>;
  }>({ _id: "global" }, { projection: { calculatorsSettings: 1 } });
  return visibleCalculatorIds(system?.calculatorsSettings);
}
