import {
  DEFAULT_CATEGORIES,
  type CategoryConfig,
  type ExpenseSettings,
  type ExpenseThemeId,
} from "../components/types";
import { ACCOUNTS, type AccountName, CURRENCIES } from "./format";

export const THEME_IDS: ExpenseThemeId[] = ["calm", "ledger", "ops"];

export const DEFAULT_EXPENSE_SETTINGS: ExpenseSettings = {
  categories: DEFAULT_CATEGORIES,
  defaultCurrency: "USD",
  defaultAccount: "UPI",
  monthlyBudget: 0,
  categoryBudgets: {},
  numberFormat: "western",
  theme: "calm",
  monthStartDay: 1,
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
        push(item.name, Array.isArray(item.subcategories) ? (item.subcategories as string[]) : []);
      }
    }
  }

  // Guarantee a usable default set when nothing valid was found.
  if (result.length === 0) return DEFAULT_CATEGORIES.map((c) => ({ ...c }));

  // Make sure "Other" exists so orphaned entries always have a home.
  if (!seen.has("other")) result.push({ name: "Other", subcategories: [] });
  return result;
}

function normalizeTheme(raw: unknown): ExpenseThemeId {
  return THEME_IDS.includes(raw as ExpenseThemeId) ? (raw as ExpenseThemeId) : "calm";
}

function normalizeCurrency(raw: unknown): string {
  return typeof raw === "string" && CURRENCIES.includes(raw as (typeof CURRENCIES)[number])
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
 * Normalize any stored (possibly legacy) expense settings shape into the
 * current ExpenseSettings shape. Safe to run on every read.
 */
export function normalizeExpenseSettings(
  raw: Partial<ExpenseSettings> | null | undefined,
): ExpenseSettings {
  if (!isRecord(raw)) {
    return { ...DEFAULT_EXPENSE_SETTINGS };
  }
  return {
    categories: normalizeCategories(raw.categories),
    defaultCurrency: normalizeCurrency(raw.defaultCurrency),
    defaultAccount: normalizeAccount(raw.defaultAccount),
    monthlyBudget:
      typeof raw.monthlyBudget === "number" && Number.isFinite(raw.monthlyBudget) && raw.monthlyBudget >= 0
        ? raw.monthlyBudget
        : 0,
    categoryBudgets: normalizeCategoryBudgets(raw.categoryBudgets),
    numberFormat: normalizeNumberFormat(raw.numberFormat),
    theme: normalizeTheme(raw.theme),
    monthStartDay: normalizeMonthStartDay(raw.monthStartDay),
  };
}
