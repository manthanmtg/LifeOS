import {
  DEFAULT_CATEGORIES,
  type CategoryConfig,
  type ExpenseSettings,
  type ExpenseThemeId,
} from "../components/types";
import { ACCOUNTS, type AccountName, CURRENCIES } from "./format";

export const THEME_IDS: ExpenseThemeId[] = ["calm", "ledger", "ops"];

/**
 * Bump whenever DEFAULT_CATEGORIES gain new categories or subcategories that
 * existing installations should receive. Stored settings whose
 * `defaultsMergedRev` is lower than this get a one-time additive merge:
 * missing default categories are appended and missing default subcategories
 * are unioned in. Categories or subcategories the user deliberately removed
 * stay removed once the revision has been persisted (any settings save does).
 */
export const CATEGORY_SEED_REV = 2;

export const DEFAULT_EXPENSE_SETTINGS: ExpenseSettings = {
  categories: DEFAULT_CATEGORIES,
  defaultCurrency: "USD",
  defaultAccount: "UPI",
  monthlyBudget: 0,
  categoryBudgets: {},
  numberFormat: "western",
  theme: "calm",
  monthStartDay: 1,
  timezone: "",
  trackIncome: true,
  trackBudgets: true,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function normalizeCategories(raw: unknown): CategoryConfig[] {
  const seen = new Set<string>();
  const result: CategoryConfig[] = [];

  const push = (name: string, subcategories: string[]) => {
    const clean = name.trim();
    if (!clean || seen.has(clean.toLowerCase())) return;
    seen.add(clean.toLowerCase());
    const subs = [
      ...new Set(
        subcategories
          .filter((s) => typeof s === "string")
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    ];
    result.push({ name: clean, subcategories: subs });
  };

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === "string") {
        push(item, []);
      } else if (isRecord(item) && typeof item.name === "string") {
        push(
          item.name,
          Array.isArray(item.subcategories)
            ? (item.subcategories as string[])
            : [],
        );
      }
    }
  }

  // Guarantee a usable default set when nothing valid was found.
  if (result.length === 0)
    return DEFAULT_CATEGORIES.map((c) => ({
      ...c,
      subcategories: [...c.subcategories],
    }));

  // Make sure "Other" exists so orphaned entries always have a home.
  if (!seen.has("other")) result.push({ name: "Other", subcategories: [] });
  return result;
}

function normalizeTheme(raw: unknown): ExpenseThemeId {
  return THEME_IDS.includes(raw as ExpenseThemeId)
    ? (raw as ExpenseThemeId)
    : "calm";
}

function normalizeCurrency(raw: unknown): string {
  return typeof raw === "string" &&
    CURRENCIES.includes(raw as (typeof CURRENCIES)[number])
    ? raw
    : "USD";
}

function normalizeAccount(raw: unknown): AccountName {
  return ACCOUNTS.includes(raw as AccountName) ? (raw as AccountName) : "UPI";
}

function normalizeNumberFormat(raw: unknown): "western" | "indian" {
  return raw === "indian" ? "indian" : "western";
}

function normalizeMonthStartDay(raw: unknown): number {
  const n = Math.round(Number(raw));
  return Number.isFinite(n) && n >= 1 && n <= 28 ? n : 1;
}

/** Keep valid IANA timezone strings; anything else means "system default". */
function normalizeTimeZone(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: trimmed });
    return trimmed;
  } catch {
    return "";
  }
}

function normalizeCategoryBudgets(raw: unknown): Record<string, number> {
  if (!isRecord(raw)) return {};
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw)) {
    const n = Number(value);
    if (typeof key === "string" && key.trim() && Number.isFinite(n) && n >= 0) {
      out[key] = n;
    }
  }
  return out;
}

/**
 * Additively merge the current DEFAULT_CATEGORIES seed into a stored
 * (already normalized) category list:
 * - default categories missing from `stored` are appended in default order;
 * - default subcategories missing from an existing category are unioned in;
 * - custom (non-default) categories are preserved, placed before "Other";
 * - matching is case-insensitive and stored casing/naming wins.
 */
export function mergeCategorySeeds(stored: CategoryConfig[]): CategoryConfig[] {
  const byKey = new Map<string, CategoryConfig>();
  for (const category of stored) {
    byKey.set(category.name.toLowerCase(), category);
  }

  const merged: CategoryConfig[] = [];
  for (const def of DEFAULT_CATEGORIES) {
    const key = def.name.toLowerCase();
    const existing = byKey.get(key);
    if (!existing) {
      merged.push({ name: def.name, subcategories: [...def.subcategories] });
      continue;
    }
    const lowerExisting = new Set(
      existing.subcategories.map((s) => s.toLowerCase()),
    );
    merged.push({
      name: existing.name,
      subcategories: [
        ...existing.subcategories,
        ...def.subcategories.filter((s) => !lowerExisting.has(s.toLowerCase())),
      ],
    });
  }

  // "Other" from the defaults is already in `merged`; insert any custom
  // stored categories before it so the catch-all stays last.
  const defaultKeys = new Set(
    DEFAULT_CATEGORIES.map((c) => c.name.toLowerCase()),
  );
  const otherIndex = merged.findIndex((c) => c.name.toLowerCase() === "other");
  const customs = stored.filter((c) => !defaultKeys.has(c.name.toLowerCase()));
  if (otherIndex >= 0) {
    merged.splice(otherIndex, 0, ...customs);
    return merged;
  }
  return [...merged, ...customs];
}

/**
 * Normalize any stored (possibly legacy) expense settings shape into the
 * current ExpenseSettings shape. Safe to run on every read.
 */
export function normalizeExpenseSettings(
  raw: Partial<ExpenseSettings> | null | undefined,
): ExpenseSettings {
  if (!isRecord(raw)) {
    return { ...DEFAULT_EXPENSE_SETTINGS };
  }
  const storedRev =
    typeof raw.defaultsMergedRev === "number" &&
    Number.isFinite(raw.defaultsMergedRev)
      ? Math.floor(raw.defaultsMergedRev)
      : 0;
  let categories = normalizeCategories(raw.categories);
  let defaultsMergedRev = storedRev;
  if (storedRev < CATEGORY_SEED_REV) {
    categories = mergeCategorySeeds(categories);
    defaultsMergedRev = CATEGORY_SEED_REV;
  }
  return {
    categories,
    defaultCurrency: normalizeCurrency(raw.defaultCurrency),
    defaultAccount: normalizeAccount(raw.defaultAccount),
    monthlyBudget:
      typeof raw.monthlyBudget === "number" &&
      Number.isFinite(raw.monthlyBudget) &&
      raw.monthlyBudget >= 0
        ? raw.monthlyBudget
        : 0,
    categoryBudgets: normalizeCategoryBudgets(raw.categoryBudgets),
    numberFormat: normalizeNumberFormat(raw.numberFormat),
    theme: normalizeTheme(raw.theme),
    monthStartDay: normalizeMonthStartDay(raw.monthStartDay),
    timezone: normalizeTimeZone(raw.timezone),
    trackIncome: raw.trackIncome !== false,
    trackBudgets: raw.trackBudgets !== false,
    defaultsMergedRev,
  };
}
