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
export const CATEGORY_SEED_REV = 4;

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
 * Old seed subcategory names (lowercased, keyed by canonical category lowercased)
 * that have an unambiguous consolidated replacement. Used both to strip superseded
 * defaults during seed migration and to roll up historical entries without
 * splitting analytics or budgets.
 */
const LEGACY_SUBCATEGORY_MAP: Record<string, Record<string, string>> = {
  housing: {
    repairs: "Repairs & Maintenance",
    "pest control": "Repairs & Maintenance",
    plumbing: "Repairs & Maintenance",
    electrical: "Repairs & Maintenance",
    gardening: "Repairs & Maintenance",
  },
  food: {
    "coffee & tea": "Drinks",
    bakery: "Snacks",
  },
  transportation: {
    parking: "Parking & Tolls",
    tolls: "Parking & Tolls",
  },
  utilities: {
    water: "Water & Gas",
    gas: "Water & Gas",
    "mobile bill": "Mobile",
  },
  "health & care": {
    doctor: "Doctor & Labs",
    "lab tests": "Doctor & Labs",
    dentist: "Dentist & Eyecare",
    eyecare: "Dentist & Eyecare",
    grooming: "Grooming & Salon",
    "salon & spa": "Grooming & Salon",
    skincare: "Skincare & Hygiene",
    hygiene: "Skincare & Hygiene",
  },
  shopping: {
    electronics: "Electronics & Gadgets",
    gadgets: "Electronics & Gadgets",
  },
  entertainment: {
    events: "Events & Concerts",
    concerts: "Events & Concerts",
    nightlife: "Nightlife & Sports",
    sports: "Nightlife & Sports",
  },
  subscriptions: {
    streaming: "Streaming & Music",
    music: "Streaming & Music",
    software: "Software & Apps",
    "app purchases": "Software & Apps",
    "cloud storage": "Cloud & Hosting",
    "domains & hosting": "Cloud & Hosting",
    news: "News & Memberships",
    memberships: "News & Memberships",
  },
  travel: {
    activities: "Activities & Visas",
    "visa & fees": "Activities & Visas",
  },
  education: {
    courses: "Courses & Certifications",
    certifications: "Courses & Certifications",
  },
  "family & pets": {
    "school fees": "Childcare & School",
    babysitting: "Childcare & School",
    toys: "Toys & Activities",
    activities: "Toys & Activities",
    "pet food": "Pet Food & Supplies",
    supplies: "Pet Food & Supplies",
    vet: "Vet & Grooming",
    grooming: "Vet & Grooming",
  },
  "gifts & donations": {
    charity: "Charity & Religious",
    religious: "Charity & Religious",
  },
  insurance: {
    home: "Home & Travel",
    travel: "Home & Travel",
  },
  investments: {
    "fixed deposits": "Fixed Deposits & Gold",
    gold: "Fixed Deposits & Gold",
  },
  "taxes & fees": {
    "vat/gst": "GST / VAT",
    "bank fees": "Bank & Service Fees",
    "atm charges": "Bank & Service Fees",
    "convenience fees": "Bank & Service Fees",
  },
  business: {
    travel: "Travel & Client Meals",
    "client meals": "Travel & Client Meals",
    contractors: "Contractors & Marketing",
    marketing: "Contractors & Marketing",
  },
};

/**
 * Superseded seed subcategories without a single 1:1 replacement in the same
 * category (e.g. "Coffee & Snacks" split into "Snacks" + "Drinks", or moved
 * to another category). Stripped from settings during migration.
 */
const EXTRA_SUPERSEDED_SUBCATEGORIES: Record<string, string[]> = {
  housing: ["property tax"],
  food: ["coffee & snacks"],
  shopping: ["device repairs", "beauty"],
  subscriptions: ["gadgets", "device repairs"],
  "taxes & fees": ["professional tax"],
};

const LEGACY_SUPERSEDED_SUBCATEGORIES: Record<string, Set<string>> = (() => {
  const result: Record<string, Set<string>> = {};
  for (const [cat, map] of Object.entries(LEGACY_SUBCATEGORY_MAP)) {
    result[cat] = new Set(Object.keys(map));
  }
  for (const [cat, extras] of Object.entries(EXTRA_SUPERSEDED_SUBCATEGORIES)) {
    const set = (result[cat] ??= new Set<string>());
    for (const item of extras) set.add(item);
  }
  return result;
})();

/**
 * Resolve a stored expense category to its canonical display name:
 * preserves an explicitly configured custom match, maps consolidated legacy
 * category names (e.g. "Health" -> "Health & Care"), and normalizes casing.
 */
export function canonicalExpenseCategory(
  category: string,
  settingsCategories?: CategoryConfig[],
): string {
  const clean = category.trim();
  if (!clean) return "";
  const configured = settingsCategories ?? DEFAULT_CATEGORIES;
  const directMatch = configured.find(
    (c) => c.name.toLowerCase() === clean.toLowerCase(),
  );
  if (directMatch) return directMatch.name;

  const mapped = LEGACY_CATEGORY_MAP[clean.toLowerCase()] ?? clean;
  const mappedLower = mapped.toLowerCase();
  const configuredMatch = configured.find(
    (c) => c.name.toLowerCase() === mappedLower,
  );
  if (configuredMatch) return configuredMatch.name;
  const defaultMatch = DEFAULT_CATEGORIES.find(
    (c) => c.name.toLowerCase() === mappedLower,
  );
  return defaultMatch ? defaultMatch.name : mapped;
}

/**
 * Resolve a stored expense subcategory to its canonical display name:
 * preserves an explicitly configured match, maps unambiguous legacy names
 * (e.g. "Coffee & Tea" -> "Drinks", "Bakery" -> "Snacks", "Parking" ->
 * "Parking & Tolls"), and normalizes casing.
 */
export function canonicalExpenseSubcategory(
  category: string,
  subcategory?: string,
  settingsCategories?: CategoryConfig[],
): string {
  const cleanSub = (subcategory ?? "").trim();
  if (!cleanSub) return "";
  const canonicalCat = canonicalExpenseCategory(category, settingsCategories);
  const catKey = canonicalCat.toLowerCase();
  const configured = settingsCategories ?? DEFAULT_CATEGORIES;
  const configuredSubs =
    configured.find((c) => c.name.toLowerCase() === catKey)?.subcategories ??
    [];
  const directMatch = configuredSubs.find(
    (s) => s.toLowerCase() === cleanSub.toLowerCase(),
  );
  if (directMatch) return directMatch;

  const mapped =
    LEGACY_SUBCATEGORY_MAP[catKey]?.[cleanSub.toLowerCase()] ?? cleanSub;
  const mappedLower = mapped.toLowerCase();
  const configuredMatch = configuredSubs.find(
    (s) => s.toLowerCase() === mappedLower,
  );
  if (configuredMatch) return configuredMatch;
  const defaultSubs =
    DEFAULT_CATEGORIES.find((c) => c.name.toLowerCase() === catKey)
      ?.subcategories ?? [];
  const defaultMatch = defaultSubs.find((s) => s.toLowerCase() === mappedLower);
  return defaultMatch ?? mapped;
}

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
