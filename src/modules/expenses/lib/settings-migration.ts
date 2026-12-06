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
export const CATEGORY_SEED_REV = 3;

const LEGACY_CATEGORY_MAP: Record<string, string> = {
  "home maintenance": "Housing",
  "tech/recurring": "Subscriptions",
  health: "Health & Care",
  "personal care": "Health & Care",
  childcare: "Family & Pets",
  "pet care": "Family & Pets",
  taxes: "Taxes & Fees",
  "fees & charges": "Taxes & Fees",
  "gifts/donations": "Gifts & Donations",
  "business expenses": "Business",
};

/**
 * Old seed subcategory names (lowercased) that were merged/renamed into the
 * consolidated defaults for each target category. Stripped during rev < 3
 * migration while preserving every custom subcategory.
 */
const LEGACY_SUPERSEDED_SUBCATEGORIES: Record<string, Set<string>> = {
  housing: new Set([
    "property tax",
    "repairs",
    "pest control",
    "plumbing",
    "electrical",
    "gardening",
  ]),
  food: new Set(["coffee & tea", "snacks", "bakery"]),
  transportation: new Set(["parking", "tolls"]),
  utilities: new Set(["water", "gas", "mobile bill"]),
  "health & care": new Set([
    "doctor",
    "lab tests",
    "dentist",
    "eyecare",
    "grooming",
    "salon & spa",
    "skincare",
    "hygiene",
  ]),
  shopping: new Set(["electronics", "gadgets", "device repairs", "beauty"]),
  entertainment: new Set(["events", "concerts", "nightlife", "sports"]),
  subscriptions: new Set([
    "streaming",
    "music",
    "software",
    "news",
    "cloud storage",
    "memberships",
    "gadgets",
    "domains & hosting",
    "app purchases",
    "device repairs",
  ]),
  travel: new Set(["activities", "visa & fees"]),
  education: new Set(["courses", "certifications"]),
  "family & pets": new Set([
    "school fees",
    "toys",
    "babysitting",
    "activities",
    "pet food",
    "vet",
    "grooming",
    "supplies",
  ]),
  "gifts & donations": new Set(["charity", "religious"]),
  insurance: new Set(["home", "travel"]),
  investments: new Set(["fixed deposits", "gold"]),
  "taxes & fees": new Set([
    "vat/gst",
    "professional tax",
    "bank fees",
    "atm charges",
    "convenience fees",
  ]),
  business: new Set(["travel", "client meals", "contractors", "marketing"]),
};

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

function migrateCategoryBudgets(
  budgets: Record<string, number>,
): Record<string, number> {
  const migrated: Record<string, number> = {};
  for (const [key, value] of Object.entries(budgets)) {
    const target = LEGACY_CATEGORY_MAP[key.toLowerCase()] ?? key;
    migrated[target] = (migrated[target] ?? 0) + value;
  }
  return migrated;
}

/**
 * Consolidate legacy default categories/subcategories and additively merge the
 * current DEFAULT_CATEGORIES seed into a stored (already normalized) list:
 * - legacy default categories that were consolidated (e.g. Home Maintenance ->
 *   Housing, Childcare + Pet Care -> Family & Pets) are merged into their target
 *   category while keeping any custom subcategories;
 * - superseded old default subcategories are replaced by their consolidated
 *   equivalents without touching custom subcategories;
 * - default categories missing from `stored` are appended in default order;
 * - default subcategories missing from an existing category are unioned in;
 * - custom (non-default) categories are preserved, placed before "Other";
 * - matching is case-insensitive and stored casing/naming wins.
 */
export function mergeCategorySeeds(stored: CategoryConfig[]): CategoryConfig[] {
  const byKey = new Map<string, CategoryConfig>();
  for (const category of stored) {
    const targetName = LEGACY_CATEGORY_MAP[category.name.toLowerCase()];
    const resolvedName = targetName ?? category.name;
    const key = resolvedName.toLowerCase();
    const superseded = LEGACY_SUPERSEDED_SUBCATEGORIES[key];
    const filteredSubs = superseded
      ? category.subcategories.filter((s) => !superseded.has(s.toLowerCase()))
      : category.subcategories;

    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        name: targetName ?? category.name,
        subcategories: [...filteredSubs],
      });
      continue;
    }

    const seenSubs = new Set(
      existing.subcategories.map((s) => s.toLowerCase()),
    );
    const mergedSubs = [...existing.subcategories];
    for (const sub of filteredSubs) {
      if (!seenSubs.has(sub.toLowerCase())) {
        seenSubs.add(sub.toLowerCase());
        mergedSubs.push(sub);
      }
    }
    byKey.set(key, { name: existing.name, subcategories: mergedSubs });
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
  const customs = [...byKey.values()].filter(
    (c) => !defaultKeys.has(c.name.toLowerCase()),
  );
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
  let categoryBudgets = normalizeCategoryBudgets(raw.categoryBudgets);
  let defaultsMergedRev = storedRev;
  if (storedRev < CATEGORY_SEED_REV) {
    categories = mergeCategorySeeds(categories);
    categoryBudgets = migrateCategoryBudgets(categoryBudgets);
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
    categoryBudgets,
    numberFormat: normalizeNumberFormat(raw.numberFormat),
    theme: normalizeTheme(raw.theme),
    monthStartDay: normalizeMonthStartDay(raw.monthStartDay),
    timezone: normalizeTimeZone(raw.timezone),
    trackIncome: raw.trackIncome !== false,
    trackBudgets: raw.trackBudgets !== false,
    defaultsMergedRev,
  };
}
